from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import joblib
import pandas as pd
import numpy as np
import json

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