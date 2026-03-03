import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Send, 
  PieChart, 
  History, 
  Lightbulb, 
  X, 
  ChevronRight,
  Wallet,
  ArrowUpRight,
  TrendingDown,
  MessageSquare,
  Bell
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  Cell 
} from 'recharts';
import Markdown from 'react-markdown';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import { parseTransaction, getSmartAnalysis } from './services/geminiService';

interface Transaction {
  id: number;
  amount: number;
  category: string;
  description: string;
  type: 'income' | 'expense';
  date: string;
}

interface Message {
  id: string;
  type: 'user' | 'ai';
  text: string;
  timestamp: Date;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'warning' | 'info' | 'success';
  date: Date;
  isRead: boolean;
}

export default function App() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [weeklyStats, setWeeklyStats] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'dashboard' | 'history' | 'profile'>('chat');
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [isAccountDeactivated, setIsAccountDeactivated] = useState(false);
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      type: 'ai',
      text: 'Halo! Saya **HematKu AI**, asisten keuangan pintarmu. \n\nKamu bisa mencatat pemasukan, pengeluaran, atau tanya apa saja tentang keuanganmu. \n\nContoh: \n- "Gaji masuk 5 juta" \n- "Beli kopi 25rb" \n- "Analisa pengeluaranku minggu ini"',
      timestamp: new Date()
    }
  ]);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoggedIn) {
      fetchTransactions();
      fetchWeeklyStats();
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (transactions.length > 0) {
      checkFinancialHealth();
    }
  }, [transactions]);

  const checkFinancialHealth = () => {
    const today = new Date().toISOString().split('T')[0];
    const todayTransactions = transactions.filter(t => t.date.startsWith(today));
    
    const totalIncome = transactions.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
    const totalExpense = transactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
    
    const todayExpense = todayTransactions.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);

    // 1. Overall Budget Check
    if (totalIncome > 0) {
      const ratio = totalExpense / totalIncome;
      if (ratio > 0.9) {
        addNotification('Bahaya Keuangan!', 'Total pengeluaranmu sudah melebihi 90% dari total pemasukan! Segera berhenti belanja non-esensial.', 'warning');
      } else if (ratio > 0.7) {
        addNotification('Peringatan Keuangan', 'Pengeluaranmu sudah mencapai 70% dari pemasukan. Waktunya berhemat.', 'warning');
      }
    }

    // 2. Daily Spike Check
    if (todayExpense > 1000000) { // Example: Warning if spending > 1jt in a day
      addNotification('Pengeluaran Tinggi', 'Kamu sudah belanja lebih dari 1 juta hari ini. Pastikan ini sesuai rencana ya!', 'info');
    }
  };

  const addNotification = (title: string, message: string, type: 'warning' | 'info' | 'success') => {
    // Prevent duplicate notifications for the same message in a short time
    setNotifications(prev => {
      const exists = prev.some(n => n.message === message && (new Date().getTime() - n.date.getTime() < 3600000));
      if (exists) return prev;
      return [{
        id: Date.now().toString(),
        title,
        message,
        type,
        date: new Date(),
        isRead: false
      }, ...prev];
    });
  };

  const markNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchTransactions = async () => {
    const res = await fetch('/api/transactions');
    const data = await res.json();
    setTransactions(data);
  };

  const fetchWeeklyStats = async () => {
    const res = await fetch('/api/stats/weekly');
    const data = await res.json();
    setWeeklyStats(data);
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isProcessing) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      type: 'user',
      text: chatInput,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, userMsg]);
    const currentInput = chatInput;
    setChatInput('');
    setIsProcessing(true);

    try {
      const parsed = await parseTransaction(currentInput);
      
      if (parsed.isAnalysisRequest) {
        const analysis = await getSmartAnalysis(transactions, currentInput);
        const aiMsg: Message = {
          id: (Date.now() + 1).toString(),
          type: 'ai',
          text: analysis || "Maaf, saya tidak bisa menganalisis saat ini.",
          timestamp: new Date()
        };
        setMessages(prev => [...prev, aiMsg]);
      } else if (parsed.amount) {
        await fetch('/api/transactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed),
        });
        
        const aiMsg: Message = {
          id: (Date.now() + 1).toString(),
          type: 'ai',
          text: `Siap! Berhasil mencatat **${parsed.type === 'income' ? 'pemasukan' : 'pengeluaran'}**: \n**${parsed.description}** sebesar **Rp ${parsed.amount.toLocaleString('id-ID')}** (${parsed.category}).`,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, aiMsg]);
        fetchTransactions();
        fetchWeeklyStats();
      } else {
        const aiMsg: Message = {
          id: (Date.now() + 1).toString(),
          type: 'ai',
          text: `Maaf, saya kurang mengerti. Kamu bisa mencatat seperti "Makan siang 25rb" atau tanya "Berapa total pengeluaranku?"`,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, aiMsg]);
      }
    } catch (error) {
      console.error('Failed to process transaction:', error);
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        type: 'ai',
        text: `Aduh, ada gangguan teknis. Coba lagi ya!`,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, aiMsg]);
    } finally {
      setIsProcessing(false);
    }
  };

  const totalExpenseToday = transactions
    .filter(t => t.type === 'expense' && format(new Date(t.date), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd'))
    .reduce((sum, t) => sum + t.amount, 0);

  const totalIncomeToday = transactions
    .filter(t => t.type === 'income' && format(new Date(t.date), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd'))
    .reduce((sum, t) => sum + t.amount, 0);

  const handleDeactivateAccount = () => {
    setIsAccountDeactivated(true);
    setIsLoggedIn(false);
    setShowDeactivateConfirm(false);
  };

  return (
    <div className="max-w-md mx-auto min-h-screen bg-pastel-green-50 flex flex-col font-sans relative overflow-hidden">
      {/* Background blobs */}
      <div className="absolute -top-20 -right-20 w-64 h-64 bg-pastel-green-200 rounded-full blur-3xl opacity-50 pointer-events-none" />
      <div className="absolute top-1/2 -left-20 w-64 h-64 bg-pastel-green-300 rounded-full blur-3xl opacity-30 pointer-events-none" />

      {!isLoggedIn ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 z-20">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="glass-card p-8 w-full text-center space-y-6"
          >
            {isAccountDeactivated ? (
              <>
                <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
                  <X className="text-red-500" size={40} />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-pastel-green-900">Akun Dinonaktifkan</h2>
                  <p className="text-pastel-green-500 text-sm mt-2">Akun Anda telah berhasil dinonaktifkan. Terima kasih telah menggunakan HematKu AI.</p>
                </div>
                <button 
                  onClick={() => setIsAccountDeactivated(false)}
                  className="w-full py-4 bg-pastel-green-500 text-white rounded-2xl font-bold shadow-lg shadow-pastel-green-200"
                >
                  Kembali ke Login
                </button>
              </>
            ) : (
              <>
                <div className="w-20 h-20 bg-pastel-green-500 rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-pastel-green-200">
                  <Wallet className="text-white" size={40} />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-pastel-green-900">Selamat Datang</h2>
                  <p className="text-pastel-green-500 text-sm">Masuk ke akun HematKu AI Anda</p>
                </div>
                <div className="space-y-4">
                  <input 
                    type="email" 
                    placeholder="Email" 
                    className="w-full p-4 bg-pastel-green-50 rounded-2xl border border-pastel-green-100 focus:ring-2 focus:ring-pastel-green-200 outline-none"
                    defaultValue="dettafitriadi83@gmail.com"
                  />
                  <input 
                    type="password" 
                    placeholder="Kata Sandi" 
                    className="w-full p-4 bg-pastel-green-50 rounded-2xl border border-pastel-green-100 focus:ring-2 focus:ring-pastel-green-200 outline-none"
                    defaultValue="password123"
                  />
                  <button 
                    onClick={() => setIsLoggedIn(true)}
                    className="w-full py-4 bg-pastel-green-500 text-white rounded-2xl font-bold shadow-lg shadow-pastel-green-200"
                  >
                    Masuk
                  </button>
                </div>
                <p className="text-xs text-pastel-green-400">Belum punya akun? <span className="text-pastel-green-600 font-bold cursor-pointer">Daftar</span></p>
              </>
            )}
          </motion.div>
        </div>
      ) : (
        <>
          {/* Header */}
          <header className="p-6 pt-12 flex justify-between items-center z-10">
            <div>
              <h1 className="text-2xl font-bold text-pastel-green-900">HematKu AI</h1>
              <p className="text-pastel-green-600 text-sm font-medium">Asisten Keuangan Pintar</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative">
                <button 
                  onClick={() => {
                    setShowNotifications(!showNotifications);
                    if (!showNotifications) markNotificationsAsRead();
                  }}
                  className="w-10 h-10 rounded-xl bg-white shadow-sm flex items-center justify-center border border-pastel-green-100 text-pastel-green-500"
                >
                  <div className="relative">
                    <Bell size={20} />
                    {notifications.some(n => !n.isRead) && (
                      <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 border-2 border-white rounded-full" />
                    )}
                  </div>
                </button>
                
                <AnimatePresence>
                  {showNotifications && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 mt-2 w-72 glass-card p-4 z-50 shadow-xl border border-pastel-green-100 max-h-96 overflow-y-auto"
                    >
                      <div className="flex justify-between items-center mb-4">
                        <h4 className="font-bold text-pastel-green-800 text-sm">Notifikasi</h4>
                        <button onClick={() => setShowNotifications(false)} className="text-pastel-green-400"><X size={14} /></button>
                      </div>
                      <div className="space-y-3">
                        {notifications.length === 0 ? (
                          <p className="text-center text-xs text-pastel-green-400 py-4">Tidak ada notifikasi baru</p>
                        ) : (
                          notifications.map(n => (
                            <div key={n.id} className={`p-3 rounded-xl border ${n.type === 'warning' ? 'bg-red-50 border-red-100' : 'bg-pastel-green-50 border-pastel-green-100'}`}>
                              <p className={`font-bold text-xs ${n.type === 'warning' ? 'text-red-600' : 'text-pastel-green-700'}`}>{n.title}</p>
                              <p className="text-[11px] text-pastel-green-600 mt-1">{n.message}</p>
                              <p className="text-[9px] text-pastel-green-400 mt-2">{format(n.date, 'dd MMM, HH:mm')}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="flex flex-col items-end">
                <div className="text-[10px] font-bold text-pastel-green-500 uppercase tracking-widest mb-1">Saldo Hari Ini</div>
                <div className="text-xl font-bold text-pastel-green-800">
                  Rp {(totalIncomeToday - totalExpenseToday).toLocaleString('id-ID')}
                </div>
              </div>
            </div>
          </header>

      {/* Main Content */}
      <main className="flex-1 px-6 pb-24 z-10 overflow-y-auto flex flex-col">
        <AnimatePresence mode="wait">
          {activeTab === 'chat' && (
            <motion.div
              key="chat"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col space-y-4 py-4"
            >
              {messages.map((msg) => (
                <div 
                  key={msg.id} 
                  className={`flex ${msg.type === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div 
                    className={`max-w-[85%] p-4 rounded-2xl text-sm shadow-sm ${
                      msg.type === 'user' 
                        ? 'bg-pastel-green-600 text-white rounded-tr-none' 
                        : 'bg-white text-pastel-green-900 rounded-tl-none border border-pastel-green-100'
                    }`}
                  >
                    <Markdown>{msg.text}</Markdown>
                    <p className={`text-[10px] mt-1 opacity-60 ${msg.type === 'user' ? 'text-right' : 'text-left'}`}>
                      {format(msg.timestamp, 'HH:mm')}
                    </p>
                  </div>
                </div>
              ))}
              {isProcessing && (
                <div className="flex justify-start">
                  <div className="bg-white p-4 rounded-2xl rounded-tl-none border border-pastel-green-100 shadow-sm flex gap-1">
                    <div className="w-1.5 h-1.5 bg-pastel-green-300 rounded-full animate-bounce" />
                    <div className="w-1.5 h-1.5 bg-pastel-green-300 rounded-full animate-bounce [animation-delay:0.2s]" />
                    <div className="w-1.5 h-1.5 bg-pastel-green-300 rounded-full animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </motion.div>
          )}

          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6 py-4"
            >
              {/* Summary Card - Improved Readability */}
              <div className="glass-card p-6 bg-white border border-pastel-green-100 shadow-sm">
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="p-4 bg-pastel-green-50 rounded-2xl border border-pastel-green-100">
                    <p className="text-pastel-green-600 text-[10px] font-bold uppercase tracking-wider mb-1">Pengeluaran</p>
                    <h2 className="text-xl font-bold text-pastel-green-900">
                      Rp {totalExpenseToday.toLocaleString('id-ID')}
                    </h2>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                    <p className="text-blue-600 text-[10px] font-bold uppercase tracking-wider mb-1">Pemasukan</p>
                    <h2 className="text-xl font-bold text-blue-900">
                      Rp {totalIncomeToday.toLocaleString('id-ID')}
                    </h2>
                  </div>
                </div>
                <div className="p-4 bg-pastel-green-900 rounded-2xl flex justify-between items-center shadow-inner">
                  <div className="text-xs font-bold text-pastel-green-200 uppercase tracking-widest">Saldo Bersih</div>
                  <div className="text-lg font-bold text-white">Rp {(totalIncomeToday - totalExpenseToday).toLocaleString('id-ID')}</div>
                </div>
              </div>

              {/* Weekly Chart */}
              <div className="glass-card p-6">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-pastel-green-800">Statistik Mingguan</h3>
                  <div className="flex gap-4 text-[10px] font-bold uppercase tracking-wider">
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-blue-400 rounded-full" />
                      <span className="text-blue-600">Masuk</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-pastel-green-500 rounded-full" />
                      <span className="text-pastel-green-600">Keluar</span>
                    </div>
                  </div>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyStats}>
                      <Tooltip 
                        cursor={{ fill: '#f0f7f4' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-white p-3 rounded-xl shadow-lg border border-pastel-green-100 text-xs space-y-1">
                                <p className="text-blue-600 font-bold">
                                  Masuk: Rp {Number(payload[1]?.value || 0).toLocaleString('id-ID')}
                                </p>
                                <p className="text-pastel-green-600 font-bold">
                                  Keluar: Rp {Number(payload[0]?.value || 0).toLocaleString('id-ID')}
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="expense" fill="#65aa91" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="income" fill="#60a5fa" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-between mt-2 text-[10px] text-pastel-green-400 font-medium uppercase tracking-wider">
                  <span>Sen</span>
                  <span>Sel</span>
                  <span>Rab</span>
                  <span>Kam</span>
                  <span>Jum</span>
                  <span>Sab</span>
                  <span>Min</span>
                </div>
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-2 gap-4">
                <div className="glass-card p-4">
                  <p className="text-[10px] font-bold text-pastel-green-400 uppercase tracking-widest">Transaksi</p>
                  <p className="text-xl font-bold text-pastel-green-800 mt-1">{transactions.length}</p>
                </div>
                <div className="glass-card p-4">
                  <p className="text-[10px] font-bold text-pastel-green-400 uppercase tracking-widest">Kategori</p>
                  <p className="text-xl font-bold text-pastel-green-800 mt-1">{new Set(transactions.map(t => t.category)).size}</p>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <h3 className="font-bold text-xl text-pastel-green-800 mb-4">Riwayat Transaksi</h3>
              {transactions.map((t) => (
                <div key={t.id} className="glass-card p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${t.type === 'income' ? 'bg-blue-100 text-blue-600' : 'bg-pastel-green-100 text-pastel-green-600'}`}>
                    {t.type === 'income' ? '💰' : 
                     t.category === 'Makan' ? '🍱' : 
                     t.category === 'Transportasi' ? '🚗' : 
                     t.category === 'Belanja' ? '🛍️' : '📦'}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-sm text-pastel-green-900">{t.description}</p>
                    <p className="text-xs text-pastel-green-400">
                      {format(new Date(t.date), 'dd MMM yyyy', { locale: id })} • {t.category}
                    </p>
                  </div>
                  <p className={`font-bold text-sm ${t.type === 'income' ? 'text-blue-500' : 'text-pastel-green-700'}`}>
                    {t.type === 'income' ? '+' : '-'}Rp {t.amount.toLocaleString('id-ID')}
                  </p>
                </div>
              ))}
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-6"
            >
              <div className="glass-card p-8 text-center">
                <div className="w-24 h-24 bg-pastel-green-100 rounded-3xl flex items-center justify-center mx-auto mb-4 border-4 border-white shadow-sm">
                  <span className="text-3xl font-bold text-pastel-green-600">DF</span>
                </div>
                <h3 className="font-bold text-xl text-pastel-green-800">Detta Fitriadi</h3>
                <p className="text-pastel-green-400 text-sm">dettafitriadi83@gmail.com</p>
                <div className="mt-4 flex justify-center gap-2">
                  <span className="px-3 py-1 bg-pastel-green-100 text-pastel-green-600 text-[10px] font-bold rounded-full uppercase">Premium User</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="px-2 text-[10px] font-bold text-pastel-green-400 uppercase tracking-widest">Pengaturan</div>
                <button className="w-full glass-card p-4 flex justify-between items-center text-pastel-green-700 hover:bg-pastel-green-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <Wallet size={18} className="text-pastel-green-400" />
                    <span className="font-medium">Metode Pembayaran</span>
                  </div>
                  <ChevronRight size={18} />
                </button>
                <button className="w-full glass-card p-4 flex justify-between items-center text-pastel-green-700 hover:bg-pastel-green-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <MessageSquare size={18} className="text-pastel-green-400" />
                    <span className="font-medium">Notifikasi & Alert</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] bg-red-100 text-red-500 px-2 py-0.5 rounded-full font-bold">Aktif</span>
                    <ChevronRight size={18} />
                  </div>
                </button>
                <button className="w-full glass-card p-4 flex justify-between items-center text-pastel-green-700 hover:bg-pastel-green-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <Lightbulb size={18} className="text-pastel-green-400" />
                    <span className="font-medium">Preferensi AI Advisor</span>
                  </div>
                  <ChevronRight size={18} />
                </button>
                
                <div className="pt-4 px-2 text-[10px] font-bold text-pastel-green-400 uppercase tracking-widest">Akun</div>
                <button 
                  onClick={() => setIsLoggedIn(false)}
                  className="w-full glass-card p-4 flex justify-between items-center text-red-500 hover:bg-red-50 transition-colors border-red-100"
                >
                  <span className="font-bold">Keluar dari Akun</span>
                  <ArrowUpRight size={18} />
                </button>

                <button 
                  onClick={() => setShowDeactivateConfirm(true)}
                  className="w-full p-4 flex justify-center items-center text-red-400 text-xs font-bold uppercase tracking-widest hover:text-red-600 transition-colors"
                >
                  Nonaktifkan Akun Selamanya
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Deactivation Confirmation Modal */}
      <AnimatePresence>
        {showDeactivateConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="glass-card p-6 w-full max-w-xs text-center space-y-6 bg-white"
            >
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                <X className="text-red-500" size={32} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-pastel-green-900">Nonaktifkan Akun?</h3>
                <p className="text-pastel-green-500 text-xs mt-2">Tindakan ini tidak dapat dibatalkan. Semua data transaksi Anda akan dihapus secara permanen.</p>
              </div>
              <div className="flex flex-col gap-2">
                <button 
                  onClick={handleDeactivateAccount}
                  className="w-full py-3 bg-red-500 text-white rounded-xl font-bold text-sm"
                >
                  Ya, Nonaktifkan
                </button>
                <button 
                  onClick={() => setShowDeactivateConfirm(false)}
                  className="w-full py-3 bg-pastel-green-100 text-pastel-green-600 rounded-xl font-bold text-sm"
                >
                  Batalkan
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white/80 backdrop-blur-lg border-t border-pastel-green-100 px-4 py-4 flex flex-col gap-4 z-20">
        {activeTab === 'chat' && (
          <form onSubmit={handleAddTransaction} className="flex items-center gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Catat uang masuk/keluar atau tanya AI..."
              className="flex-1 p-3 bg-pastel-green-50 rounded-xl border-none focus:ring-2 focus:ring-pastel-green-200 text-sm text-pastel-green-900 placeholder:text-pastel-green-300"
            />
            <button 
              disabled={isProcessing || !chatInput.trim()}
              type="submit"
              className="w-10 h-10 bg-pastel-green-500 text-white rounded-xl flex items-center justify-center shadow-md disabled:opacity-50"
            >
              <Send size={18} />
            </button>
          </form>
        )}
        
        <div className="flex justify-between items-center">
          <button 
            onClick={() => setActiveTab('chat')}
            className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'chat' ? 'text-pastel-green-600' : 'text-pastel-green-300'}`}
          >
            <MessageSquare size={22} />
            <span className="text-[9px] font-bold uppercase tracking-tighter">AI Chat</span>
          </button>

          <button 
            onClick={() => setActiveTab('dashboard')}
            className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'dashboard' ? 'text-pastel-green-600' : 'text-pastel-green-300'}`}
          >
            <PieChart size={22} />
            <span className="text-[9px] font-bold uppercase tracking-tighter">Dasbor</span>
          </button>

          <button 
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'history' ? 'text-pastel-green-600' : 'text-pastel-green-300'}`}
          >
            <History size={22} />
            <span className="text-[9px] font-bold uppercase tracking-tighter">Riwayat</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('profile')}
            className={`flex flex-col items-center gap-1 flex-1 ${activeTab === 'profile' ? 'text-pastel-green-600' : 'text-pastel-green-300'}`}
          >
            <div className="w-5 h-5 rounded-full bg-current opacity-20 absolute" />
            <span className="text-xs font-bold">DF</span>
            <span className="text-[9px] font-bold uppercase tracking-tighter">Profil</span>
          </button>
        </div>
      </nav>
    </>
  )}
</div>
  );
}
