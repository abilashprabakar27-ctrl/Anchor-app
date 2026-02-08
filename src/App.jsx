import { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import { analyzeMemory, analyzeSafety, analyzeText } from './geminiService';
import { Loader2, Send, ShieldCheck, Plus, Bell, Mic, BookOpen, Moon, Sun, Users, ArrowRight } from 'lucide-react';

export default function App() {
  const [view, setView] = useState("intro"); 
  const [isDarkMode, setIsDarkMode] = useState(false);
  
  const [profiles, setProfiles] = useState([]); 
  const [currentUser, setCurrentUser] = useState(null);
  
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newLang, setNewLang] = useState("English");
  const [newContext, setNewContext] = useState("");

  const [memory, setMemory] = useState([]);
  const [messages, setMessages] = useState([]);
  const [userInput, setUserInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [reminders, setReminders] = useState([]);
  const [taskInput, setTaskInput] = useState("");
  const [timeInput, setTimeInput] = useState("");
  const [voices, setVoices] = useState([]); 
  
  const webcamRef = useRef(null);

  useEffect(() => {
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;500;700;900&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);

    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      setVoices(available);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  const playSystemSound = (type) => {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'alert') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.6);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    }
  };

  const speak = (text) => {
    if (!text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    
    let langCode = 'en-US';
    if (currentUser?.language === 'Tamil') langCode = 'ta-IN';
    if (currentUser?.language === 'Hindi') langCode = 'hi-IN';

    const preferredVoice = voices.find(v => v.lang.includes(langCode));
    if (preferredVoice) utterance.voice = preferredVoice;

    utterance.rate = 0.9; 
    window.speechSynthesis.speak(utterance);
  };

  const handleEnterApp = () => {
    setView("profile-select");
    playSystemSound('click');
  };

  const handleCreateProfile = () => {
    if (!newName || !newContext) return alert("Please enter a Name and Context.");
    
    const newProfile = {
      id: Date.now(),
      name: newName,
      language: newLang,
      context: newContext
    };
    
    setProfiles([...profiles, newProfile]);
    setCurrentUser(newProfile);
    
    setNewName("");
    setNewContext("");
    setShowCreateForm(false);
    
    setView("dashboard");
    setTimeout(() => speak(`Hello ${newProfile.name}. I am ready.`), 500);
  };

  const handleSelectProfile = (profile) => {
    setCurrentUser(profile);
    setView("dashboard");
    setTimeout(() => speak(`Welcome back, ${profile.name}.`), 500);
  };

  const handleBackToProfiles = () => {
    setView("profile-select");
    setCurrentUser(null);
  };

  const captureFrame = () => {
    if (webcamRef.current) {
      const screenshot = webcamRef.current.getScreenshot();
      if (screenshot) {
        setMemory(prev => {
          const updated = [...prev, screenshot];
          if (updated.length > 5) updated.shift();
          return updated;
        });
      }
    }
  };

  useEffect(() => {
    if (view === 'dashboard') {
      const interval = setInterval(captureFrame, 3000); 
      return () => clearInterval(interval);
    }
  }, [view]);

  const processQuery = async (queryOverride = null) => {
    const query = typeof queryOverride === 'string' ? queryOverride : userInput;
    if (!query.trim()) return;

    setMessages(prev => [...prev, { role: 'user', text: query }]);
    setUserInput("");
    setIsThinking(true);

    const contextString = reminders.map(r => `${r.text} at ${new Date(r.time).toLocaleTimeString()}`).join(", ");
    
    const response = await analyzeMemory(memory, query, contextString, currentUser);

    setMessages(prev => [...prev, { role: 'ai', text: response }]);
    speak(response);
    setIsThinking(false);
  };

  const handleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return alert("Browser does not support voice input.");
    
    const recognition = new SpeechRecognition();
    let langCode = 'en-US';
    if (currentUser?.language === 'Tamil') langCode = 'ta-IN';
    if (currentUser?.language === 'Hindi') langCode = 'hi-IN';
    
    recognition.lang = langCode; 
    setIsListening(true);
    
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setUserInput(transcript);
      processQuery(transcript);
      setIsListening(false);
    };
    
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const runSafetyScan = async () => {
    if (!webcamRef.current) return;
    const img = webcamRef.current.getScreenshot();
    setMessages(prev => [...prev, { role: 'user', text: "Scanning room..." }]);
    setIsThinking(true);
    const response = await analyzeSafety(img, currentUser);
    setMessages(prev => [...prev, { role: 'ai', text: response }]);
    speak(response);
    setIsThinking(false);
  };

  const runTextReader = async () => {
    if (!webcamRef.current) return;
    const img = webcamRef.current.getScreenshot();
    setMessages(prev => [...prev, { role: 'user', text: "Reading text..." }]);
    setIsThinking(true);
    const response = await analyzeText(img, currentUser);
    setMessages(prev => [...prev, { role: 'ai', text: response }]);
    speak(response);
    setIsThinking(false);
  };

  const addTask = () => {
    if (!taskInput.trim() || !timeInput) return;
    setReminders(prev => [...prev, { 
      id: Date.now(), 
      text: taskInput, 
      time: timeInput, 
      alerted: false, 
      active: false 
    }]);
    setTaskInput(""); setTimeInput("");
  };

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      setReminders(prev => prev.map(task => {
        if (!task.alerted && task.time) {
          const taskTime = new Date(task.time);
          if (now >= taskTime && (now - taskTime) < 60000) {
            playSystemSound('alert');
            const alertText = `Reminder: ${task.text}`;
            speak(alertText);
            setMessages(m => [...m, { role: 'ai', text: `⏰ ${alertText}` }]);
            return { ...task, alerted: true, active: true };
          }
        }
        return task;
      }));
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const theme = {
    bg: isDarkMode ? 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)' : 'linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)',
    glass: isDarkMode ? 'rgba(30, 41, 59, 0.8)' : 'rgba(255, 255, 255, 0.8)',
    text: isDarkMode ? '#e2e8f0' : '#334155',
    inputBg: isDarkMode ? 'rgba(15, 23, 42, 0.6)' : 'rgba(255,255,255,0.9)',
    accent: '#6366f1',
    danger: '#ef4444'
  };

  if (view === 'intro') {
    return (
      <div style={{ position: 'fixed', inset: 0, background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'white', fontFamily: "'Outfit', sans-serif" }}>
        <div style={{ fontSize: '80px', marginBottom: '10px', animation: 'bounce 2s infinite' }}>⚓</div>
        <h1 style={{ fontSize: '60px', fontWeight: '900', letterSpacing: '-2px', background: 'linear-gradient(to right, #c7d2fe, #fff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>ANCHOR</h1>
        <p style={{ fontSize: '20px', color: '#a5b4fc', marginTop: '10px' }}>Your Intelligent Companion</p>
        <button onClick={handleEnterApp} style={{ marginTop: '40px', padding: '16px 40px', borderRadius: '50px', border: 'none', background: '#4f46e5', color: 'white', fontSize: '18px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
          Initialize System <ArrowRight />
        </button>
      </div>
    );
  }

  if (view === 'profile-select') {
    return (
      <div style={{ position: 'fixed', inset: 0, background: theme.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Outfit', sans-serif", color: theme.text }}>
        <div style={{ background: theme.glass, padding: '40px', borderRadius: '32px', width: '500px', maxWidth: '90%', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', border: '1px solid rgba(255,255,255,0.3)' }}>
          
          {!showCreateForm ? (
            <>
              <h2 style={{ fontSize: '32px', marginBottom: '10px', textAlign: 'center' }}>Who is using Anchor?</h2>
              <p style={{ textAlign: 'center', opacity: 0.7, marginBottom: '30px' }}>Select a profile or create a new one.</p>
              
              <div style={{ display: 'grid', gap: '15px', maxHeight: '300px', overflowY: 'auto' }}>
                {profiles.map(p => (
                  <button key={p.id} onClick={() => handleSelectProfile(p)} style={{ padding: '20px', borderRadius: '16px', border: 'none', background: theme.inputBg, color: theme.text, fontSize: '18px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '15px', transition: 'transform 0.2s' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: theme.accent, color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Users size={20}/></div>
                    {p.name}
                  </button>
                ))}
                
                <button onClick={() => setShowCreateForm(true)} style={{ padding: '20px', borderRadius: '16px', border: '2px dashed ' + theme.accent, background: 'transparent', color: theme.accent, fontSize: '18px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                  <Plus size={24}/> Create New Profile
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: '28px', marginBottom: '20px' }}>New Profile</h2>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>NAME</label>
                  <input placeholder="e.g., Grandma Alice" value={newName} onChange={e => setNewName(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '10px', border: 'none', background: theme.inputBg, color: theme.text, fontSize: '16px' }} />
                </div>

                <div>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>LANGUAGE</label>
                  <select value={newLang} onChange={e => setNewLang(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '10px', border: 'none', background: theme.inputBg, color: theme.text, fontSize: '16px' }}>
                    <option value="English">English</option>
                    <option value="Tamil">Tamil</option>
                    <option value="Hindi">Hindi</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>PERSONAL CONTEXT</label>
                  <textarea placeholder="e.g. Has Alzheimer's. Grandson is Rahul. Needs reminders for heart pills." value={newContext} onChange={e => setNewContext(e.target.value)} style={{ width: '100%', padding: '12px', height: '100px', borderRadius: '10px', border: 'none', background: theme.inputBg, color: theme.text, fontSize: '16px', fontFamily: 'inherit' }} />
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                  <button onClick={() => setShowCreateForm(false)} style={{ flex: 1, padding: '14px', borderRadius: '12px', border: 'none', background: 'transparent', color: theme.text, cursor: 'pointer' }}>Cancel</button>
                  <button onClick={handleCreateProfile} style={{ flex: 1, padding: '14px', borderRadius: '12px', border: 'none', background: theme.accent, color: 'white', fontWeight: 'bold', cursor: 'pointer' }}>Save Profile</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100vh', background: theme.bg, fontFamily: "'Outfit', sans-serif", padding: '30px', gap: '30px', color: theme.text, overflow: 'hidden' }}>
      
      <div style={{ position: 'absolute', top: 20, left: 30, right: 30, zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button onClick={handleBackToProfiles} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', padding: '8px 16px', borderRadius: '20px', color: 'white', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Users size={16}/> Switch Profile
        </button>
        <button onClick={() => setIsDarkMode(!isDarkMode)} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', padding: '10px', borderRadius: '50%', color: isDarkMode ? '#fbbf24' : '#fff', cursor: 'pointer' }}>
          {isDarkMode ? <Sun size={20}/> : <Moon size={20}/>}
        </button>
      </div>

      <div style={{ flex: 1.4, background: theme.glass, backdropFilter: 'blur(20px)', borderRadius: '32px', padding: '10px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ borderRadius: '24px', overflow: 'hidden', flex: 1, position: 'relative', background: '#000' }}>
          <Webcam ref={webcamRef} audio={false} screenshotFormat="image/jpeg" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{ position: 'absolute', top: 20, left: 20, background: 'rgba(0,0,0,0.6)', color: '#10b981', padding: '6px 12px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 'bold' }}>
            <div style={{ width: '8px', height: '8px', background: '#10b981', borderRadius: '50%' }} /> LIVE
          </div>
          <div style={{ position: 'absolute', bottom: 30, width: '100%', display: 'flex', justifyContent: 'center', gap: '15px' }}>
            <button onClick={runSafetyScan} disabled={isThinking} style={{ padding: '14px 24px', borderRadius: '50px', border: 'none', background: '#fff', color: theme.danger, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isThinking ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Verify Safety
            </button>
            <button onClick={runTextReader} disabled={isThinking} style={{ padding: '14px 24px', borderRadius: '50px', border: 'none', background: '#fff', color: theme.accent, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isThinking ? <Loader2 className="animate-spin" /> : <BookOpen />} Read Text
            </button>
          </div>
        </div>
      </div>

      <div style={{ flex: 1.2, background: theme.glass, backdropFilter: 'blur(20px)', borderRadius: '32px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '24px', borderBottom: `1px solid ${isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)'}` }}>
          <h2 style={{ margin: 0, fontSize: '20px' }}>{currentUser?.name}</h2>
          <span style={{ fontSize: '12px', opacity: 0.7 }}>{currentUser?.language} Mode Active</span>
        </div>
        <div style={{ flex: 1, padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          {messages.map((msg, i) => (
            <div key={i} style={{ alignSelf: msg.role === 'ai' ? 'flex-start' : 'flex-end', maxWidth: '85%', padding: '16px', borderRadius: '18px', background: msg.role === 'ai' ? (isDarkMode ? 'rgba(255,255,255,0.1)' : 'white') : theme.accent, color: msg.role === 'ai' ? theme.text : 'white' }}>{msg.text}</div>
          ))}
          {isListening && <div style={{ alignSelf: 'center', color: theme.danger, fontWeight: 'bold' }}>Listening...</div>}
        </div>
        <div style={{ padding: '20px', display: 'flex', gap: '12px' }}>
          <button onClick={handleVoiceInput} style={{ width: '50px', height: '50px', borderRadius: '50px', border: 'none', background: isListening ? theme.danger : theme.inputBg, color: isListening ? 'white' : theme.text, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Mic size={20}/></button>
          <input type="text" value={userInput} onChange={e => setUserInput(e.target.value)} placeholder="Type here..." style={{ flex: 1, padding: '0 20px', borderRadius: '15px', border: 'none', background: theme.inputBg, color: theme.text, outline: 'none' }} onKeyPress={e => e.key === 'Enter' && processQuery()} />
          <button onClick={() => processQuery()} style={{ width: '50px', borderRadius: '50px', border: 'none', background: theme.accent, color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Send size={20}/></button>
        </div>
      </div>

      <div style={{ flex: 0.8, background: theme.glass, backdropFilter: 'blur(20px)', borderRadius: '32px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Bell size={20} /> <b>Tasks</b>
        </div>
        <div style={{ flex: 1, padding: '0 24px', overflowY: 'auto' }}>
          {reminders.map(task => (
            <div key={task.id} style={{ background: task.active ? 'rgba(239, 68, 68, 0.1)' : theme.inputBg, padding: '16px', marginBottom: '12px', borderRadius: '16px', borderLeft: `4px solid ${task.active ? theme.danger : theme.accent}` }}>
              <div style={{ fontWeight: 'bold' }}>{task.text}</div>
              <div style={{ fontSize: '12px', opacity: 0.7 }}>{new Date(task.time).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
            </div>
          ))}
        </div>
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px', background: isDarkMode ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.3)' }}>
          <input type="text" value={taskInput} onChange={e => setTaskInput(e.target.value)} placeholder="New Task..." style={{ padding: '12px', borderRadius: '12px', border: 'none', background: theme.inputBg, color: theme.text }} />
          <div style={{ display: 'flex', gap: '10px' }}>
            <input type="datetime-local" value={timeInput} onChange={e => setTimeInput(e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '12px', border: 'none', background: theme.inputBg, color: theme.text }} />
            <button onClick={addTask} style={{ width: '44px', borderRadius: '12px', border: 'none', background: '#10b981', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Plus/></button>
          </div>
        </div>
      </div>
    </div>
  );
}