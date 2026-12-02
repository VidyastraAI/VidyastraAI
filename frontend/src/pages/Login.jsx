import { useState, useEffect, useRef } from 'react';
import ERPLayout from '../components/ERPLayout';
import api from '../services/api';

const Login = ({ onLogin, onNavigate }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaCode, setCaptchaCode] = useState(() => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    return code;
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const canvasRef = useRef(null);

  const generateCaptcha = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    setCaptchaCode(code);
  };

  const drawCaptcha = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#eff6ff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(${Math.floor(Math.random() * 100)}, ${Math.floor(Math.random() * 150)}, 255, 0.4)`;
      ctx.lineWidth = Math.random() * 2 + 1;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }
    ctx.font = 'bold 24px Courier New';
    ctx.fillStyle = '#003A6A';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < captchaCode.length; i++) {
      const x = 15 + i * 20, y = canvas.height / 2 + (Math.random() * 10 - 5);
      const angle = (Math.random() * 30 - 15) * Math.PI / 180;
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.fillText(captchaCode[i], 0, 0); ctx.restore();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(0, 58, 106, ${Math.random() * 0.3})`;
      ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
    }
  };

  useEffect(() => {
    if (captchaCode) drawCaptcha();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captchaCode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim()) { setErrorMsg('Please enter Username'); return; }
    if (!password.trim()) { setErrorMsg('Please enter Password'); return; }
    if (captchaInput.toLowerCase() !== captchaCode.toLowerCase()) {
      setErrorMsg('Invalid CAPTCHA. Please try again.');
      generateCaptcha(); setCaptchaInput(''); return;
    }
    try {
      setSigningIn(true);
      setErrorMsg('');
      const res = await api.login(username, password);
      if (res.success) {
        onLogin(res.user.role, res.user.name);
      } else {
        setErrorMsg('Login failed');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Login failed');
    } finally {
      setSigningIn(false);
    }
  };


  return (
    <ERPLayout isPublic onNavigate={onNavigate}>
      <div style={{ flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '30px 15px' }}>
        <div className="login-card animate-fade-in">
          <div className="login-header">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#003a6a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 21a6 6 0 0 0-12 0" /><circle cx="12" cy="10" r="4" /><path d="M12 2v2" />
            </svg>
            <h1 className="login-heading">VidyastraAI Login</h1>
          </div>
          <br />

          {errorMsg && (
            <div className="alert alert-danger" style={{ fontSize: '13px', borderRadius: '6px', padding: '10px 15px', marginBottom: '12px' }}>
              <strong>Error: </strong>{errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="username" style={{ fontWeight: 600, color: '#4b5563' }}>Username:</label>
              <input type="text" className="form-control" id="username" autoComplete="username" autoCapitalize="none" placeholder="Enter Username" value={username} onChange={e => setUsername(e.target.value)} style={{ borderRadius: '6px', height: '38px' }} />
            </div>
            <div className="form-group">
              <label htmlFor="pwd" style={{ fontWeight: 600, color: '#4b5563' }}>Password:</label>
              <input type="password" className="form-control" id="pwd" autoComplete="current-password" placeholder="Enter Password" value={password} onChange={e => setPassword(e.target.value)} style={{ borderRadius: '6px', height: '38px' }} />
            </div>
            <div className="form-group" style={{ marginBottom: '12px' }}>
              <label htmlFor="captcha" style={{ fontWeight: 600, color: '#4b5563', display: 'block' }}>CAPTCHA:</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <canvas ref={canvasRef} width="130" height="45" className="captcha-canvas" onClick={generateCaptcha} title="Click to refresh" />
                <button type="button" className="btn btn-default" onClick={generateCaptcha} style={{ height: '45px', borderRadius: '6px' }} title="Refresh" aria-label="Refresh CAPTCHA">
                  <span className="glyphicon glyphicon-refresh"></span>
                </button>
              </div>
            </div>
            <div className="form-group">
              <input type="text" className="form-control" id="captcha" autoComplete="off" autoCapitalize="none" placeholder="Enter Captcha Here" value={captchaInput} onChange={e => setCaptchaInput(e.target.value)} style={{ borderRadius: '6px', height: '38px' }} />
            </div>
            <br />
            <button type="submit" disabled={signingIn} className="btn btn-primary" style={{ width: '100%', borderRadius: '8px', fontSize: '15px', fontWeight: 'bold', height: '42px', backgroundColor: '#003A6A', border: 'none' }}>
              {signingIn ? 'Signing in…' : 'Login'}
            </button>
            <br /><br />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <a style={{ color: '#990000', cursor: 'pointer', fontSize: '14px' }} onClick={() => onNavigate('forgot')}>Forgot Password?</a>
            </div>
          </form>


        </div>
      </div>
    </ERPLayout>
  );
};

export default Login;
