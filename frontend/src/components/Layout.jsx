import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ClipboardCheck,
  FileText,
  LogOut,
  Mic,
  PhoneCall,
  Search,
  Settings,
  Sprout,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import HelplineModal from './HelplineModal';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [helplineOpen, setHelplineOpen] = useState(false);

  const navItems = [];
  if (user) {
    navItems.push({ to: '/submit', label: 'Speak / Submit', icon: Mic });
    navItems.push({ to: '/claims', label: user.role === 'farmer' ? 'My Claims' : 'All Claims', icon: FileText });
    if (user.role === 'officer' || user.role === 'admin') {
      navItems.push({ to: '/approvals', label: 'Approval Queue', icon: ClipboardCheck });
      navItems.push({ to: '/dashboard', label: 'Dashboard', icon: BarChart3 });
    }
    if (user.role === 'admin') {
      navItems.push({ to: '/settings', label: 'Policy & AI', icon: Settings });
    }
  }
  navItems.push({ to: '/track', label: 'Track ID', icon: Search });

  const isActive = (to) => location.pathname === to || (to !== '/' && location.pathname.startsWith(to + '/'));

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] pb-20 md:pb-0">
      {/* Top Native-App Header */}
      <header className="no-print sticky top-0 z-30 bg-[#1B5E20] text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to={user ? '/submit' : '/'} className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#D97706] flex items-center justify-center shadow-inner">
              <Sprout className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="font-extrabold text-base sm:text-lg leading-none tracking-tight">
                Kissan Vani
              </div>
              <div className="text-[11px] text-emerald-100 leading-tight mt-0.5">
                Voice-First Crop Relief AI
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition ${
                    isActive(item.to)
                      ? 'bg-white text-[#1B5E20] shadow-sm'
                      : 'text-emerald-50 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHelplineOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs sm:text-sm shadow transition"
            >
              <PhoneCall className="w-4 h-4" />
              <span className="hidden sm:inline">Need Help? Call</span>
              <span className="sm:hidden">Help</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden lg:block text-right leading-tight">
                  <div className="text-xs font-bold">{user.name}</div>
                  <div className="text-[10px] uppercase tracking-wider text-[#FCD34D] font-bold">
                    {user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  title="Log out"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="px-3.5 py-2 rounded-xl bg-white text-[#1B5E20] font-bold text-xs sm:text-sm shadow hover:bg-emerald-50 transition"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-7">
        {children}
      </main>

      {/* Desktop Footer */}
      <footer className="no-print hidden md:block border-t border-[#E5E1D8] bg-white/70 py-4 text-xs text-gray-600">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <span>
            🌾 <strong>Kissan Vani</strong> — Multimodal Voice & Workflow Automation Agent (22 Indian Languages + Open-Source & Gemini AI)
          </span>
          <button
            type="button"
            onClick={() => setHelplineOpen(true)}
            className="text-[#1B5E20] font-bold hover:underline inline-flex items-center gap-1"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Kisan Helpline: 1800-180-1551 / 14447
          </button>
        </div>
      </footer>

      {/* Mobile Native Bottom Navigation Bar */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5E1D8] shadow-[0_-4px_12px_rgba(0,0,0,0.06)] flex items-center justify-around h-16 px-1">
        {user ? (
          <>
            <Link
              to="/submit"
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-bold ${
                isActive('/submit') ? 'text-[#1B5E20]' : 'text-gray-500'
              }`}
            >
              <Mic className="w-5 h-5" />
              Speak
            </Link>
            <Link
              to="/track"
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-bold ${
                isActive('/track') ? 'text-[#1B5E20]' : 'text-gray-500'
              }`}
            >
              <Search className="w-5 h-5" />
              Track
            </Link>
            <Link
              to={user.role === 'farmer' ? '/claims' : '/approvals'}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-bold ${
                isActive('/claims') || isActive('/approvals') ? 'text-[#1B5E20]' : 'text-gray-500'
              }`}
            >
              <FileText className="w-5 h-5" />
              {user.role === 'farmer' ? 'My Claims' : 'Queue'}
            </Link>
            {user.role !== 'farmer' && (
              <Link
                to="/dashboard"
                className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-bold ${
                  isActive('/dashboard') ? 'text-[#1B5E20]' : 'text-gray-500'
                }`}
              >
                <BarChart3 className="w-5 h-5" />
                Stats
              </Link>
            )}
          </>
        ) : (
          <>
            <Link
              to="/login"
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-bold ${
                isActive('/login') ? 'text-[#1B5E20]' : 'text-gray-500'
              }`}
            >
              <Sprout className="w-5 h-5" />
              Sign In
            </Link>
            <Link
              to="/track"
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-bold ${
                isActive('/track') ? 'text-[#1B5E20]' : 'text-gray-500'
              }`}
            >
              <Search className="w-5 h-5" />
              Track Claim
            </Link>
          </>
        )}
        <button
          type="button"
          onClick={() => setHelplineOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[11px] font-bold text-[#D97706]"
        >
          <PhoneCall className="w-5 h-5" />
          Helpline
        </button>
      </nav>

      <HelplineModal open={helplineOpen} onClose={() => setHelplineOpen(false)} />
    </div>
  );
}

