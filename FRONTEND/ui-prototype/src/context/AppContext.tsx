import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  mockUser, 
  mockKPIs, 
  mockTimeSeriesData, 
  mockCategoryData, 
  mockAnomalies, 
  mockInsights, 
  mockTransactions 
} from '../mockData';

// Data Types
export type User = typeof mockUser;
export type KPIs = typeof mockKPIs;
export type TimeSeriesData = typeof mockTimeSeriesData;
export type CategoryData = typeof mockCategoryData;
export type Anomaly = typeof mockAnomalies[0];
export type Insight = typeof mockInsights[0];
export type Transaction = typeof mockTransactions[0];

type AppContextType = {
  // UI State
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (collapsed: boolean) => void;
  dateRange: string;
  setDateRange: (range: string) => void;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
  
  // Data State
  user: User | null;
  kpis: KPIs | null;
  timeSeriesData: TimeSeriesData;
  categoryData: CategoryData;
  anomalies: Anomaly[];
  insights: Insight[];
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  
  // Actions
  fetchData: () => Promise<void>;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [dateRange, setDateRange] = useState('this-month');
  const [isLoading, setIsLoading] = useState(true);

  // Data State Initializers
  const [user, setUser] = useState<User | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // -------------------------------------------------------------
  // DYNAMIC COMPUTATIONS FROM TRANSACTIONS
  // -------------------------------------------------------------
  const kpis = React.useMemo(() => {
    let totalSpending = 0;
    let anomalyCount = 0;
    
    transactions.forEach(t => {
      totalSpending += t.amount;
      if (t.isAnomaly) anomalyCount++;
    });
    
    const avgTransaction = transactions.length > 0 ? totalSpending / transactions.length : 0;
    
    return {
      totalSpending,
      spendingTrend: 0, // Mock trend
      avgTransaction,
      anomalyCount,
      topCategory: 'N/A'
    };
  }, [transactions]);

  const anomalies = React.useMemo(() => {
    return transactions
      .filter(t => t.isAnomaly)
      .map(t => ({
        id: t.id,
        date: t.date,
        category: t.category,
        amount: t.amount,
        risk: 'High',
        notes: 'Flagged by ML Model',
        reviewed: false
      }));
  }, [transactions]);

  const [timeSeriesData] = useState<TimeSeriesData>([]);
  const [categoryData] = useState<CategoryData>([]);
  const [insights] = useState<Insight[]>([]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // Simulate network delay for backend mockup
      await new Promise(resolve => setTimeout(resolve, 800));
      
      // Load user profile but start dashboard empty!
      setUser(mockUser);
      // We no longer set mock transactions so the dashboard starts completely blank
      // as the user requested ("initially the dash board will be emplty")
      setTransactions([]);
      
    } catch (error) {
      console.error("Failed to fetch dashboard data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        isSidebarCollapsed,
        setIsSidebarCollapsed,
        dateRange,
        setDateRange,
        isLoading,
        setIsLoading,
        
        user,
        kpis,
        timeSeriesData,
        categoryData,
        anomalies,
        insights,
        transactions,
        setTransactions,
        
        fetchData
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
