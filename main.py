from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import io
import csv
from pydantic import BaseModel
import joblib
import pandas as pd
import numpy as np
import json
import os
import google.generativeai as genai
from dotenv import load_dotenv

app = FastAPI()

# Add CORS middleware to allow the frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

# -----------------------------
# LOAD MODELS
# -----------------------------
scaler = joblib.load("models/scaler.pkl")
kmeans = joblib.load("models/kmeans.pkl")
iso_forest = joblib.load("models/isolation_forest.pkl")

# Load feature columns
with open("models/feature_columns.json") as f:
    feature_columns = json.load(f)

# -----------------------------
# INPUT FORMAT
# -----------------------------
class TransactionInput(BaseModel):
    user_id: int
    amount: float
    category: str
    payment_mode: str
    date: str   # "YYYY-MM-DD"


# -----------------------------
# FEATURE ENGINEERING
# -----------------------------
def create_features(data):
    df = pd.DataFrame([data])

    # Normalize inputs
    category_value = data['category'].strip().title()
    raw_payment = data['payment_mode'].strip().lower()
    
    # Map raw payment to standard model types
    if 'card' in raw_payment:
        payment_value = 'card'
    elif 'net' in raw_payment or 'bank' in raw_payment:
        payment_value = 'bank transfer'
    elif 'wallet' in raw_payment or 'pay' in raw_payment:
        payment_value = 'wallet'
    else:
        payment_value = raw_payment

    # Convert date
    df['date'] = pd.to_datetime(df['date'])

    # -----------------------------
    # BASIC FEATURES
    # -----------------------------
    df['amount_log'] = np.log1p(df['amount'])

    df['month'] = df['date'].dt.month
    df['day_of_week'] = df['date'].dt.dayofweek
    df['is_weekend'] = df['day_of_week'].isin([5, 6]).astype(int)
    df['is_month_start'] = df['date'].dt.is_month_start.astype(int)
    df['is_month_end'] = df['date'].dt.is_month_end.astype(int)
    df['week_of_month'] = (df['date'].dt.day - 1) // 7 + 1

    # Default user-based features
    # Instead of setting user's average amount to the exact current amount (which hides the anomaly),
    # we use a baseline average to accurately detect if this amount is uniquely high.
    baseline_avg = 6500.0  # From training_summary.json (avg_transaction)
    df['user_transaction_count'] = 10  # Simulate an existing user history
    df['user_avg_amount'] = baseline_avg
    df['days_since_last'] = 2
    df['is_above_avg'] = (df['amount'] > baseline_avg).astype(int)

    # -----------------------------
    # 🔥 IMPORTANT FIX
    # -----------------------------
    # Convert payment_mode to numeric
    payment_map = {
        "upi": 1,
        "cash": 2,
        "card": 3,
        "bank transfer": 4,
        "wallet": 5
    }

    df['payment_mode'] = payment_map.get(payment_value, 0)

    # -----------------------------
    # DUMMY FEATURES
    # -----------------------------
    df[f"cat_{category_value}"] = 1
    df[f"dow_{df['day_of_week'].iloc[0]}"] = 1
    df[f"payment_{payment_value.title()}"] = 1

    # -----------------------------
    # MATCH TRAINING FEATURES
    # -----------------------------
    for col in feature_columns:
        if col not in df.columns:
            df[col] = 0

    df = df[feature_columns]

    # Ensure numeric
    df = df.fillna(0)
    df = df.apply(pd.to_numeric, errors='coerce').fillna(0)

    return df


# -----------------------------
# ROUTES
# -----------------------------
@app.get("/")
def home():
    return {"message": "API running 🚀"}


@app.post("/upload-csv")
async def upload_csv(file: UploadFile = File(...)):
    contents = await file.read()
    decoded = contents.decode("utf-8")
    reader = csv.DictReader(io.StringIO(decoded))
    
    results = []
    baseline_avg = 6500.0
    
    for idx, row in enumerate(reader):
        try:
            user_id = row.get("user_id", row.get("User_ID", 1))
            amount_val = row.get("amount", row.get("Transaction_Amount", 0))
            if not amount_val:
                continue
            amount = float(amount_val)
            
            category = row.get("category", row.get("Category", "Other"))
            payment_mode = row.get("payment_mode", row.get("Payment_Mode", "Card"))
            date = row.get("date", row.get("Transaction_Date", row.get("Date", "")))
            
            if not date or amount == 0:
                continue
                
            data = {
                "user_id": int(user_id) if str(user_id).isdigit() else 1,
                "amount": amount,
                "category": category,
                "payment_mode": payment_mode,
                "date": date
            }
            
            df = create_features(data)
            scaled = scaler.transform(df)
            
            cluster = int(kmeans.predict(scaled)[0])
            anomaly = int(iso_forest.predict(df)[0])
            
            if amount > (baseline_avg * 50):
                anomaly = -1
                
            is_anomaly = bool(anomaly == -1)
            
            results.append({
                "id": f"t_csv_{idx}",
                "userId": f"U{user_id}",
                "date": date,
                "description": f"{category} (Imported)",
                "category": category,
                "amount": amount,
                "mode": payment_mode,
                "isAnomaly": is_anomaly,
                "riskLevel": "High" if is_anomaly else "Low",
                "cluster": cluster
            })
        except Exception:
            continue
            
    return {"transactions": results}



@app.post("/predict")
def predict(data: TransactionInput):

    df = create_features(data.dict())

    # Scale for KMeans (Behavioral clustering was trained on scaled data)
    scaled = scaler.transform(df)

    # Predict (Isolation Forest was trained on UNSCALED data)
    cluster = int(kmeans.predict(scaled)[0])
    anomaly = int(iso_forest.predict(df)[0])

    # -----------------------------
    # EXTREME OUTLIER HEURISTIC
    # -----------------------------
    # Tree-based models (like Isolation Forest) cannot extrapolate beyond the min/max values 
    # they saw during training. An absurdly high amount (e.g. 5 Crores) will just fall into 
    # a terminal leaf node which may be labeled "Normal".
    baseline_avg = 6500.0
    if data.amount > (baseline_avg * 50):  # e.g., > 325,000
        anomaly = -1

    return {
        "cluster": cluster,
        "anomaly": "Yes" if anomaly == -1 else "No"
    }


# -----------------------------
# AI CHATBOT INTEGRATION
# -----------------------------
load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# Configure Gemini if key exists
if GEMINI_API_KEY and GEMINI_API_KEY != "YOUR_API_KEY_HERE":
    genai.configure(api_key=GEMINI_API_KEY)

class ChatRequest(BaseModel):
    query: str
    context: str

@app.post("/chat")
def chat_with_bot(req: ChatRequest):
    if not GEMINI_API_KEY or GEMINI_API_KEY == "YOUR_API_KEY_HERE":
        return {"response": "System Alert: I am missing my Gemini API key! Please add your API key to the backend `.env` file and restart the server so I can start analyzing your finances."}
    
    try:
        model = genai.GenerativeModel('gemini-2.5-flash')
        
        # Load enhanced insights if available
        insights_context = "{}"
        try:
            with open("outputs/enhanced_insights_result.json", "r") as f:
                insights_context = f.read()
        except Exception:
            pass
        
        system_prompt = f"""You are 'FinScan Assistant', a highly intelligent AI financial advisor. 
Your goal is to answer the user's financial questions and give smart budgeting and anomaly suggestions based strictly on their provided transaction history.
Be concise, helpful, and professional. 

USER DETAILED INSIGHTS (Aggregated Summaries, Cluster profiles, Savings ideas):
{insights_context}

USER RECENT TRANSACTION CONTEXT (JSON list of their recent transactions):
{req.context}

Respond directly to the user's latest query below using the context above. Keep responses under 4 sentences unless asked for a detailed breakdown.
User Query: {req.query}
"""
        response = model.generate_content(system_prompt)
        return {"response": response.text}
    except Exception as e:
        return {"response": f"Sorry, I encountered an error connecting to the AI model: {str(e)}"}