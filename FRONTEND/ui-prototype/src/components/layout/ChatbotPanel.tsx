import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, User, Loader2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAppContext } from '../../context/AppContext';
import { ApiService } from '../../services/api';
import './ChatbotPanel.css';

interface ChatbotPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChatbotPanel: React.FC<ChatbotPanelProps> = ({ isOpen, onClose }) => {
  const { transactions } = useAppContext();
  const [query, setQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const [messages, setMessages] = useState([
    { id: 1, type: 'bot', text: 'Hello! I am FinScan AI. Ask me anything about your spending trends, anomalies, or savings opportunities!' }
  ]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!query.trim()) return;
    
    const userText = query.trim();
    const newMsg = { id: Date.now(), type: 'user', text: userText };
    
    setMessages(prev => [...prev, newMsg]);
    setQuery('');
    setIsTyping(true);

    try {
      // Summarize transactions to send as context (limited to latest 50 to save tokens)
      const contextData = JSON.stringify(
        transactions.slice(0, 50).map(t => ({
          date: t.date,
          amount: t.amount,
          category: t.category,
          detected_anomaly: t.isAnomaly
        }))
      );

      const aiData = await ApiService.chatWithBot(userText, contextData);
      
      setMessages(prev => [...prev, { id: Date.now() + 1, type: 'bot', text: aiData.response }]);
    } catch (err) {
      setMessages(prev => [...prev, { id: Date.now() + 1, type: 'bot', text: "Error connecting to AI Backend. Please make sure the proxy server is running." }]);
    } finally {
      setIsTyping(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="chatbot-overlay" onClick={onClose}>
      <div className="chatbot-panel" onClick={e => e.stopPropagation()}>
        <div className="chatbot-header">
          <div className="chatbot-title">
            <Bot size={20} className="text-primary" />
            <h3>FinScan Assistant</h3>
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        
        <div className="chatbot-messages">
          {messages.map(msg => (
            <div key={msg.id} className={`chat-message ${msg.type}`}>
              <div className="msg-avatar">
                {msg.type === 'bot' ? <Bot size={16} /> : <User size={16} />}
              </div>
              <div className="msg-bubble">
                <p style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</p>
              </div>
            </div>
          ))}
          {isTyping && (
            <div className="chat-message bot animate-fade-in">
              <div className="msg-avatar">
                <Bot size={16} />
              </div>
              <div className="msg-bubble flex items-center gap-2 text-secondary">
                <Loader2 size={16} className="animate-spin" />
                <span className="text-xs font-semibold uppercase tracking-wider">Analyzing Context...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="chatbot-input">
          <input 
            type="text" 
            value={query} 
            onChange={e => setQuery(e.target.value)}
            placeholder="Ask about your finances..."
            onKeyDown={e => e.key === 'Enter' && handleSend()}
          />
          <Button 
            variant="primary" 
            size="sm" 
            onClick={handleSend}
            disabled={!query.trim()}
            className="send-btn"
          >
            <Send size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
};
