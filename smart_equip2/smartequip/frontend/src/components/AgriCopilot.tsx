import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  Bot,
  MapPin,
  ChevronRight,
  HelpCircle,
  Lightbulb,
  Key,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Check,
  Globe
} from 'lucide-react';
import { askCopilot } from '../api';
import { Equipment } from '../types';
import { useAuth } from '../context/AuthContext';

interface ChatMessage {
  id: string;
  sender: 'user' | 'copilot';
  text: string;
  kannadaText?: string;
  equipment?: Equipment[];
  tips?: string[];
  timestamp: string;
}

export const AgriCopilot: React.FC = () => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);

  // Gemini API Key state
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [savedGeminiKey, setSavedGeminiKey] = useState<string>(() => {
    return localStorage.getItem('gemini_api_key') || '';
  });

  // Voice speech-to-text state
  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'kn-IN' | 'en-IN'>('kn-IN');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      sender: 'copilot',
      text: 'Namaskara! I am your Bellary Agri Copilot 🌾. How can I help you today? You can ask in Kannada or English about tractors for cotton plowing in Siruguppa, wetland harvesters in Kampli, or seed drills in Moka.',
      kannadaText: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಬಳ್ಳಾರಿ ಕೃಷಿ ಸಹಾಯಕ (Agri Copilot) 🌾. ನೀವು ಕನ್ನಡದಲ್ಲಿಯೇ ಪ್ರಶ್ನೆ ಕೇಳಬಹುದು. ಸಿರುಗುಪ್ಪ, ಕಂಪ್ಲಿ, ಕುರುಗೋಡು ಭಾಗದ ಟ್ರ್ಯಾಕ್ಟರ್, ಭತ್ತದ ಹಾರ್ವೆಸ್ಟರ್ ಹಾಗೂ ಸ್ಪ್ರೇಯರ್‌ಗಳ ಬಾಡಿಗೆ ಮಾಹಿತಿಯನ್ನು ಕೇಳಿ ತಿಳಿಯಿರಿ.',
      tips: [
        'Harvesters can be booked 48 hours prior to harvest in the Tungabhadra river belt.',
        'High-HP tractors (50-60 HP) are best suited for deep black cotton soil plowing in Siruguppa.'
      ],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  const quickPrompts = [
    '🚜 ಹತ್ತಿ ಬೆಳೆಯ ಉಳುಮೆಗೆ ಟ್ರ್ಯಾಕ್ಟರ್ ಬೇಕು',
    '🌾 ಕಂಪ್ಲಿಯಲ್ಲಿ ಭತ್ತದ ಹಾರ್ವೆಸ್ಟರ್ ದರ ಎಷ್ಟು?',
    '🌱 ಕುರುಗೋಡಿನಲ್ಲಿ 9-ಸಾಲು ಬಿತ್ತನೆ ಬೀಜದ ಯಂತ್ರ',
    '💧 ಸಿರುಗುಪ್ಪದಲ್ಲಿ 16-ಅಡಿ ಬೂಮ್ ಸ್ಪ್ರೇಯರ್',
    'Best 4WD tractor in Kurugodu'
  ];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSaveKey = () => {
    const trimmed = geminiKeyInput.trim();
    if (trimmed) {
      localStorage.setItem('gemini_api_key', trimmed);
      setSavedGeminiKey(trimmed);
    } else {
      localStorage.removeItem('gemini_api_key');
      setSavedGeminiKey('');
    }
    setShowKeyModal(false);
  };

  // Text-to-speech
  const speakText = (text: string, id: string) => {
    if (!('speechSynthesis' in window)) return;
    if (speakingMsgId === id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    // Prefer Kannada or Indian voice
    utterance.lang = /[\u0C80-\u0CFF]/.test(text) ? 'kn-IN' : 'en-IN';
    utterance.rate = 0.95;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(id);
    window.speechSynthesis.speak(utterance);
  };

  // Voice Speech-to-Text Recognition
  const toggleSpeechRecognition = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please type your message.');
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = voiceLang; // 'kn-IN' for Kannada, 'en-IN' for English
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          setInputMessage((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setIsListening(false);
      };

      recognition.onerror = (e: any) => {
        console.error('Speech recognition error:', e);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (e) {
      console.error('Error starting speech recognition:', e);
      setIsListening(false);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputMessage;
    if (!text.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage('');
    setLoading(true);

    try {
      const response = await askCopilot(text.trim(), undefined, undefined, savedGeminiKey || undefined, user?.id);
      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'copilot',
        text: response.reply,
        kannadaText: response.reply_kannada,
        equipment: response.recommended_equipment,
        tips: response.tips,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: 'copilot',
        text: err instanceof Error
          ? `${err.message} Please try again once the connection is restored.`
          : 'Sorry, I could not process that request. Please check the backend connection and try again.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="copilot-widget-container">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="copilot-floating-btn"
          title="Open Bellary Agri Copilot (ಕೃಷಿ ಸಹಾಯಕ)"
        >
          <div className="copilot-btn-icon">
            <Bot size={24} />
          </div>
          <div className="copilot-btn-text">
            <span className="copilot-btn-title">Agri Copilot 🌾</span>
            <span className="copilot-btn-sub">Bellary Village AI</span>
          </div>
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="copilot-window">
          {/* Header */}
          <div className="copilot-header">
            <div className="copilot-header-info">
              <div className="copilot-avatar">
                <Bot size={20} />
              </div>
              <div>
                <h3 className="copilot-title flex items-center gap-1.5">
                  <span>Bellary Agri Copilot</span>
                  {savedGeminiKey && <span className="gemini-active-pill">Gemini AI ⚡</span>}
                </h3>
                <span className="copilot-status">
                  <span className="status-dot-green"></span>
                  Active • Kannada & English
                </span>
              </div>
            </div>

            <div className="copilot-header-actions flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setGeminiKeyInput(savedGeminiKey);
                  setShowKeyModal(true);
                }}
                className={`copilot-key-btn ${savedGeminiKey ? 'has-key' : ''}`}
                title={savedGeminiKey ? 'Gemini API Key active (Click to update)' : 'Add Gemini API Key for Live AI'}
              >
                <Key size={16} />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="copilot-close-btn"
                title="Close Copilot"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Quick Prompts Bar (Kannada + English) */}
          <div className="quick-prompts-bar">
            {quickPrompts.map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(prompt)}
                className="quick-prompt-chip"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Messages Body */}
          <div className="copilot-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`chat-bubble-wrap ${msg.sender}`}>
                <div className="chat-bubble">
                  {/* Speaker Text-to-Speech Button */}
                  {msg.sender === 'copilot' && (
                    <button
                      type="button"
                      onClick={() => speakText(msg.kannadaText || msg.text, msg.id)}
                      className="speech-listen-btn"
                      title="Listen in Kannada / English (ಧ್ವನಿ ಆಲಿಸಿ)"
                    >
                      {speakingMsgId === msg.id ? <VolumeX size={15} /> : <Volume2 size={15} />}
                    </button>
                  )}

                  {msg.kannadaText && (
                    <p className="kannada-text font-medium leading-relaxed mb-2 text-slate-900 bg-emerald-50/60 p-2.5 rounded-lg border border-emerald-100">
                      {msg.kannadaText}
                    </p>
                  )}

                  {(!msg.kannadaText || msg.text !== msg.kannadaText) && (
                    <p className="bubble-text text-slate-700">{msg.text}</p>
                  )}

                  {/* Recommended Equipment Cards inside chat */}
                  {msg.equipment && msg.equipment.length > 0 && (
                    <div className="chat-equipment-list">
                      <span className="recs-title">
                        Recommended for Bellary fields (ಶಿಫಾರಸು ಮಾಡಿದ ಯಂತ್ರಗಳು):
                      </span>
                      {msg.equipment.map((item) => (
                        <div key={item.id} className="chat-equipment-item">
                          <div className="item-details">
                            <span className="item-name font-bold text-slate-800">{item.name}</span>
                            <span className="item-meta">
                              📍 {item.village} • ₹{item.rental_price_per_day}/day • {item.units_available} ready
                            </span>
                          </div>
                          <Link
                            to={`/equipment/${item.id}`}
                            onClick={() => setIsOpen(false)}
                            className="btn btn-sm btn-outline chat-view-btn text-xs font-bold"
                          >
                            <span>Rent This</span>
                            <ChevronRight size={14} />
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Agronomic Tips */}
                  {msg.tips && msg.tips.length > 0 && (
                    <div className="chat-tips-box">
                      <div className="tips-header">
                        <Lightbulb size={14} className="text-amber" />
                        <span>Agri Tips for Bellary (ಕೃಷಿ ಸಲಹೆಗಳು):</span>
                      </div>
                      <ul>
                        {msg.tips.map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <span className="msg-time">{msg.timestamp}</span>
                </div>
              </div>
            ))}

            {loading && (
              <div className="chat-bubble-wrap copilot">
                <div className="chat-bubble loading-bubble">
                  <span className="dot-pulse"></span>
                  <span className="dot-pulse"></span>
                  <span className="dot-pulse"></span>
                  <span className="loading-label">
                    Processing in Kannada & analyzing Bellary database...
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Voice Language Toggle & Mic */}
          <div className="copilot-voice-bar flex items-center justify-between px-3 py-1 bg-slate-100 text-xs text-slate-600 border-t border-slate-200">
            <div className="flex items-center gap-1.5">
              <span>Speech Lang:</span>
              <button
                type="button"
                onClick={() => setVoiceLang(voiceLang === 'kn-IN' ? 'en-IN' : 'kn-IN')}
                className="voice-lang-pill font-bold text-emerald-800 underline"
              >
                {voiceLang === 'kn-IN' ? 'ಕನ್ನಡ (kn-IN)' : 'English (en-IN)'}
              </button>
            </div>
            {isListening && <span className="text-red-600 font-bold animate-pulse">● Listening... Speak in Kannada</span>}
          </div>

          {/* Input Box with Voice Mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="copilot-input-area"
          >
            <input
              type="text"
              placeholder="ಕನ್ನಡದಲ್ಲಿ ಪ್ರಶ್ನಿಸಿ (e.g. ಹತ್ತಿ ಬೆಳೆಗೆ ಟ್ರ್ಯಾಕ್ಟರ್ ಬೇಕು)..."
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              className="copilot-input"
            />

            {/* Voice Input Button */}
            <button
              type="button"
              onClick={toggleSpeechRecognition}
              className={`copilot-mic-btn ${isListening ? 'listening' : ''}`}
              title="Speak in Kannada or English (ಧ್ವನಿ ಮೂಲಕ ಮಾತನಾಡಿ)"
            >
              {isListening ? <MicOff size={18} className="text-red-500" /> : <Mic size={18} />}
            </button>

            <button
              type="submit"
              disabled={loading || !inputMessage.trim()}
              className="copilot-send-btn"
              title="Send message"
            >
              <Send size={16} />
            </button>
          </form>

          {/* Gemini API Key Configuration Modal */}
          {showKeyModal && (
            <div className="key-modal-overlay">
              <div className="key-modal-box p-4 bg-white rounded-xl shadow-2xl border border-slate-200 max-w-sm mx-auto">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Key size={16} className="text-amber-500" />
                    <span>Gemini API Key Setup</span>
                  </h4>
                  <button onClick={() => setShowKeyModal(false)} className="text-slate-400 hover:text-slate-600">
                    ✕
                  </button>
                </div>
                <p className="text-xs text-slate-600 mb-3">
                  Enter your Google Gemini API key to activate live reasoning in Kannada and English for Bellary farmers.
                </p>
                <input
                  type="password"
                  placeholder="Paste AIzaSy... key"
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  className="form-control text-xs mb-3 font-mono"
                />
                <div className="flex gap-2 justify-end">
                  {savedGeminiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem('gemini_api_key');
                        setSavedGeminiKey('');
                        setShowKeyModal(false);
                      }}
                      className="btn btn-outline text-red-600 btn-sm text-xs"
                    >
                      Remove Key
                    </button>
                  )}
                  <button type="button" onClick={handleSaveKey} className="btn btn-primary btn-sm text-xs font-bold">
                    Save Key (ಉಳಿಸಿ)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AgriCopilot;
