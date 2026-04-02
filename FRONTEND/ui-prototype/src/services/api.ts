import axios from 'axios';
import toast from 'react-hot-toast';

// ✅ FIX 1: Correct FastAPI URL
const API_BASE_URL = 'http://127.0.0.1:8000';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const errorMsg =
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred';
    toast.error(`API Error: ${errorMsg}`);
    return Promise.reject(error);
  }
);

// -----------------------------
// TYPES
// -----------------------------
export interface PredictFormValues {
  amount: number;
  category: string;
  paymentMode: string;
  date: string;
  userId: string;
}

export interface PredictionResult {
  isAnomaly: boolean;
  riskLevel: 'Low' | 'Medium' | 'High';
  cluster: number;
  explanation: string;
}

// -----------------------------
// SERVICE METHODS
// -----------------------------
export const ApiService = {

  getSummary: async () => {
    const response = await apiClient.get('/summary');
    return response.data;
  },

  getInsights: async () => {
    const response = await apiClient.get('/insights');
    return response.data;
  },

  getUserProfile: async (userId: string) => {
    const response = await apiClient.get(`/user/${userId}`);
    return response.data;
  },

  // 🔥 MAIN FIXED FUNCTION
  predictTransaction: async (data: PredictFormValues): Promise<PredictionResult> => {
    try {
      const response = await apiClient.post('/predict', {
        user_id: parseInt(data.userId.replace(/\D/g, "")) || 1,
        amount: data.amount,
        category: data.category,
        payment_mode: data.paymentMode.toLowerCase(),
        date: data.date
      });

      const result = response.data;

      // 🔥 Convert backend → frontend format
      return {
        cluster: result.cluster,
        isAnomaly: result.anomaly === "Yes",
        riskLevel: result.anomaly === "Yes" ? "High" : "Low",
        explanation:
          result.anomaly === "Yes"
            ? "This transaction deviates from normal behavioral patterns and is flagged as suspicious."
            : "This transaction aligns with normal user spending behavior."
      };

    } catch (error) {
      throw error;
    }
  },

  getVisualizationsList: async () => {
    const response = await apiClient.get('/visualizations');
    return response.data;
  },

  getVisualizationImageUrl: (filename: string) => {
    return `${API_BASE_URL}/visualizations/${filename}`;
  },

  checkHealth: async () => {
    const response = await apiClient.get('/');
    return response.data;
  },

  chatWithBot: async (query: string, context: string): Promise<{ response: string }> => {
    try {
      const response = await apiClient.post('/chat', {
        query: query,
        context: context
      });
      return response.data;
    } catch (error) {
      console.error("Chat API Error:", error);
      throw error;
    }
  },

  uploadCSV: async (file: File) => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await apiClient.post('/upload-csv', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    } catch (error) {
      console.error("Upload CSV Error:", error);
      throw error;
    }
  }
};