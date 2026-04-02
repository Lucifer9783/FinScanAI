import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '../ui/Card';
import { 
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend 
} from 'recharts';
import { ApiService } from '../../services/api';

const COLORS = ['#4F8EF7', '#22C55E', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#EAB308', '#EF4444'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const formatRupee = (value: number) => `₹${value.toLocaleString('en-IN')}`;

export const InsightsCharts: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch data using the existing ApiService without modifying it
    ApiService.getInsights()
      .then(res => {
         setData(res);
         setLoading(false);
      })
      .catch(err => {
         console.error("Failed to fetch insights data:", err);
         setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-48 text-secondary animate-pulse">
        Loading ML Insights Data...
      </div>
    );
  }

  if (!data || Object.keys(data).length === 0) {
    return null;
  }

  // Generate Chart 1: Monthly Spend Trend
  const monthlyData = Object.keys(data.monthly_trend || {}).map(key => ({
    name: key,
    spend: data.monthly_trend[key]
  }));

  // Generate Chart 2: Category Breakdown
  const categoryData = Object.keys(data.category_breakdown?.sum || {}).map(key => ({
    name: key,
    spend: data.category_breakdown.sum[key]
  }));

  // Generate Chart 3: Cluster Size Distribution
  const clusterData = Object.keys(data)
    .filter(key => key.startsWith('cluster_'))
    .map(key => ({
      name: data[key].cluster_name || key.replace('_', ' ').toUpperCase(),
      size: data[key].size || 0
    }));

  // Generate Chart 4: Weekly Spending Pattern
  const weeklyData = Object.keys(data.weekly_pattern || {})
    .sort((a, b) => parseInt(a) - parseInt(b)) // Ensure 0-6 order
    .map(key => ({
      name: DAYS[parseInt(key)] || key,
      spend: data.weekly_pattern[key]
    }));

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-bg border border-border p-3 rounded-lg shadow-lg">
          <p className="font-bold text-sm text-text-primary mb-1">{label || payload[0].name}</p>
          <p className="text-primary font-semibold text-sm">
            {formatRupee(payload[0].value)}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8 animate-fade-in w-full">
      
      {/* Chart 1: Monthly Spend Trend */}
      <Card>
        <div className="p-6 border-b border-border">
          <h3 className="text-lg font-bold text-text-primary">Monthly Spend Trend</h3>
        </div>
        <CardContent className="p-6 h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlyData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} dy={10} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} />
              <Tooltip content={<CustomTooltip />} />
              <Line type="monotone" dataKey="spend" stroke="var(--color-primary)" strokeWidth={3} dot={{ r: 4, strokeWidth: 2, fill: 'var(--color-bg)' }} activeDot={{ r: 6, fill: 'var(--color-primary)' }} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Chart 2: Category Breakdown */}
      <Card>
        <div className="p-6 border-b border-border">
          <h3 className="text-lg font-bold text-text-primary">Category Breakdown</h3>
        </div>
        <CardContent className="p-6 h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} dy={10} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="spend" radius={[4, 4, 0, 0]} maxBarSize={60}>
                {categoryData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Chart 3: Cluster Size Distribution */}
      <Card>
        <div className="p-6 border-b border-border">
          <h3 className="text-lg font-bold text-text-primary">Cluster Size Distribution</h3>
        </div>
        <CardContent className="p-6 h-[320px] flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={clusterData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={5}
                dataKey="size"
                nameKey="name"
              >
                {clusterData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip 
                formatter={(value: any) => [value, 'Users']}
                contentStyle={{ backgroundColor: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: '8px' }}
              />
              <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px', fill: 'var(--color-text-secondary)' }} />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Chart 4: Weekly Spending Pattern */}
      <Card>
        <div className="p-6 border-b border-border">
          <h3 className="text-lg font-bold text-text-primary">Weekly Spending Pattern</h3>
        </div>
        <CardContent className="p-6 h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} dy={10} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--color-text-secondary)' }} tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="spend" radius={[4, 4, 0, 0]} maxBarSize={60} fill="var(--color-success)" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

    </div>
  );
};
