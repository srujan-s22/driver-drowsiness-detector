import { useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';

// --- MediaPipe landmark indices for the Eyes ---
const RIGHT_EYE_INDICES = [33, 160, 158, 133, 153, 144];
const LEFT_EYE_INDICES = [362, 385, 387, 263, 373, 380];

const calculateDistance = (p1, p2) => Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));

const calculateEAR = (eye) => {
  const v1 = calculateDistance(eye[1], eye[5]);
  const v2 = calculateDistance(eye[2], eye[4]);
  const h = calculateDistance(eye[0], eye[3]);
  return (v1 + v2) / (2.0 * h);
};

// --- AUDIO ALARM SYSTEM (Web Audio API) ---
class AlarmSynthesizer {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
  }

  start() {
    if (this.isPlaying) return; 
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'square'; 
    osc.frequency.setValueAtTime(880, this.ctx.currentTime); 
    
    const lfo = this.ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = 6; 
    
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 1;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.start();
    lfo.start();
    
    this.isPlaying = true;
  }

  stop() {
    if (this.ctx && this.isPlaying) {
      this.ctx.close(); 
      this.isPlaying = false;
    }
  }
}

function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const faceLandmarkerRef = useRef(null);
  const requestRef = useRef(null);
  const streamRef = useRef(null);
  const consecutiveFramesRef = useRef(0);
  const isActiveRef = useRef(false);
  const alarmRef = useRef(new AlarmSynthesizer());

  const earThresholdRef = useRef(0.25);
  const frameThresholdRef = useRef(20);

  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [statusText, setStatusText] = useState("Initializing model...");
  const [isDrowsy, setIsDrowsy] = useState(false);
  const [earThreshold, setEarThreshold] = useState(0.25);
  const [frameThreshold, setFrameThreshold] = useState(20);

  useEffect(() => {
    async function initModel() {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU"
          },
          outputFaceBlendshapes: false,
          runningMode: "VIDEO",
          numFaces: 1
        });
        setIsLoading(false);
        setStatusText("System ready. Camera dormant.");
      } catch (error) {
        console.error("Error initializing model:", error);
        setStatusText("Model initialization failed.");
      }
    }
    initModel();

    return () => {
      if (faceLandmarkerRef.current) faceLandmarkerRef.current.close();
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      alarmRef.current.stop();
      stopWebcam();
    };
  }, []);

  const toggleWebcam = async () => {
    if (isWebcamActive) {
      stopWebcam();
      setIsWebcamActive(false);
      isActiveRef.current = false;
      setStatusText("Camera stopped.");
      
      resetDrowsiness();
      
      if (canvasRef.current) {
         const ctx = canvasRef.current.getContext('2d');
         ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    } else {
      try {
        setStatusText("Mounting camera sequence...");
        const unlockCtx = new (window.AudioContext || window.webkitAudioContext)();
        unlockCtx.resume().then(() => unlockCtx.close());

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: false
        });
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          streamRef.current = stream;
          videoRef.current.addEventListener('loadeddata', predictWebcam);
        }
        
        setIsWebcamActive(true);
        isActiveRef.current = true;
        setStatusText("Active Monitoring");
      } catch (error) {
        setStatusText("Webcam access denied.");
      }
    }
  };

  const stopWebcam = () => {
    if (streamRef.current) {
       streamRef.current.getTracks().forEach(track => track.stop());
       streamRef.current = null;
    }
    if (requestRef.current) {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = null;
    }
    alarmRef.current.stop();
  };

  const resetDrowsiness = () => {
     consecutiveFramesRef.current = 0;
     alarmRef.current.stop();
     setIsDrowsy(false);
     
     const frameText = document.getElementById('frame-val');
     if (frameText) {
       frameText.innerText = `0 / ${frameThresholdRef.current}`;
       frameText.className = 'metric-value';
     }
     const earText = document.getElementById('ear-val');
     if (earText) earText.innerText = "—";
     
     const faceText = document.getElementById('face-status-val');
     if (faceText) {
       faceText.innerText = isWebcamActive ? "Awaiting Data" : "Offline";
       faceText.className = "metric-value placeholder";
     }
     const statusTextDOM = document.getElementById('status-val');
     if (statusTextDOM) {
       statusTextDOM.innerText = "—";
       statusTextDOM.className = "metric-value placeholder";
     }
  };

  const handleTestAlarm = () => {
    if (alarmRef.current.isPlaying) {
      alarmRef.current.stop();
    } else {
      alarmRef.current.start();
      setTimeout(() => alarmRef.current.stop(), 2000);
    }
  };

  const handleEarChange = (e) => {
    const val = parseFloat(e.target.value);
    setEarThreshold(val);
    earThresholdRef.current = val;
    resetDrowsiness();
  };

  const handleFrameChange = (e) => {
    const val = parseInt(e.target.value);
    setFrameThreshold(val);
    frameThresholdRef.current = val;
    resetDrowsiness();
  };

  const predictWebcam = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    if (!video || !canvas || !faceLandmarkerRef.current || !isActiveRef.current) return;

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    let startTimeMs = performance.now();
    const ctx = canvas.getContext('2d');
    const drawingUtils = new DrawingUtils(ctx);

    try {
      const results = faceLandmarkerRef.current.detectForVideo(video, startTimeMs);

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const faceStatusText = document.getElementById('face-status-val');
      const statusTextDOM = document.getElementById('status-val');

      if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        if (faceStatusText && faceStatusText.innerText !== "Detected") {
            faceStatusText.innerText = "Detected";
            faceStatusText.className = "metric-value safe";
        }

        // Minimalist neutral drawing styles
        for (const landmarks of results.faceLandmarks) {
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_TESSELATION, { color: "#C0C0C040", lineWidth: 0.5 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, { color: "#e4e4e7", lineWidth: 1.5 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, { color: "#e4e4e7", lineWidth: 1.5 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, { color: "#e4e4e7", lineWidth: 1 });
        }

        const landmarks = results.faceLandmarks[0];
        const rightEye = RIGHT_EYE_INDICES.map(idx => landmarks[idx]);
        const leftEye = LEFT_EYE_INDICES.map(idx => landmarks[idx]);
        const avgEAR = (calculateEAR(rightEye) + calculateEAR(leftEye)) / 2.0;

        if (avgEAR < earThresholdRef.current) {
          consecutiveFramesRef.current += 1;
        } else {
          consecutiveFramesRef.current = 0;
        }

        const currentlyDrowsy = consecutiveFramesRef.current >= frameThresholdRef.current;

        if (currentlyDrowsy) {
           alarmRef.current.start(); 
        } else {
           alarmRef.current.stop();
        }

        const earText = document.getElementById('ear-val');
        if (earText) earText.innerText = avgEAR.toFixed(3);
        
        const frameText = document.getElementById('frame-val');
        if (frameText) {
           frameText.innerText = `${consecutiveFramesRef.current} / ${frameThresholdRef.current}`;
           frameText.className = `metric-value ${currentlyDrowsy ? 'danger' : ''}`;
        }

        if (statusTextDOM) {
            statusTextDOM.innerText = currentlyDrowsy ? "DROWSY" : "ALERT";
            statusTextDOM.className = `metric-value ${currentlyDrowsy ? 'danger' : 'safe'}`;
        }

        setIsDrowsy(prev => prev !== currentlyDrowsy ? currentlyDrowsy : prev);

      } else {
        consecutiveFramesRef.current = 0;
        alarmRef.current.stop();
        setIsDrowsy(false);
        
        if (faceStatusText && faceStatusText.innerText !== "Not Detected") {
            faceStatusText.innerText = "Not Detected";
            faceStatusText.className = "metric-value danger";
        }
        
        const earText = document.getElementById('ear-val');
        if (earText) earText.innerText = "—";
        const frameText = document.getElementById('frame-val');
        if (frameText) {
          frameText.innerText = `0 / ${frameThresholdRef.current}`;
          frameText.className = `metric-value`;
        }
        if (statusTextDOM) {
            statusTextDOM.innerText = "—";
            statusTextDOM.className = "metric-value placeholder";
        }
      }
      ctx.restore();
    } catch (err) {
      console.error("Tracking Error:", err);
    }

    if (isActiveRef.current) {
      requestRef.current = requestAnimationFrame(predictWebcam);
    }
  };

  return (
    <div className={`app-container ${isDrowsy ? 'state-drowsy' : 'state-normal'}`}>
      <div className="app-wrapper">
        <header className="app-header">
          <h1>Driver Drowsiness Detector</h1>
          <p className="app-subtitle">Real-Time EAR Tracking & Analysis Tool</p>
        </header>

        {isDrowsy && (
          <div className="alert-banner">
            <div><strong>DROWSINESS DETECTED</strong> &mdash; Please pull over or take a break.</div>
          </div>
        )}

        <main className="main-content">
          <div className="video-section">
            <div className="video-header">
              <span className="section-title">Camera Feed Analysis</span>
              <span className={`status-badge ${isLoading ? 'loading' : isWebcamActive ? 'active' : 'idle'}`}>
                {statusText}
              </span>
            </div>
            
            <div className="video-container">
              <video
                ref={videoRef}
                className="input-video"
                autoPlay
                playsInline
                muted
                style={{ display: isWebcamActive ? 'block' : 'none' }}
              ></video>
              <canvas
                ref={canvasRef}
                className="output-canvas"
                style={{ display: isWebcamActive ? 'block' : 'none' }}
              ></canvas>
              {!isWebcamActive && !isLoading && (
                <div className="video-placeholder">
                  <div className="camera-icon">👁️</div>
                  <p>System offline. Awaiting start command.</p>
                </div>
              )}
              {isLoading && (
                <div className="video-placeholder">
                  <div className="spinner"></div>
                  <p>Loading Deep Learning Models...</p>
                </div>
              )}
            </div>
          </div>

          <div className="dashboard-grid">
            <section className="dashboard-card">
              <h2 className="card-title">Detection Thresholds</h2>
              <div className="slider-group">
                <div className="slider-header">
                  <label>EAR Threshold</label>
                  <span>{earThreshold.toFixed(2)}</span>
                </div>
                <input 
                  type="range" min="0.15" max="0.35" step="0.01" 
                  value={earThreshold} onChange={handleEarChange} disabled={!isWebcamActive} 
                />
              </div>

              <div className="slider-group" style={{ marginTop: '1rem' }}>
                <div className="slider-header">
                  <label>Tolerance Frames</label>
                  <span>{frameThreshold} frames</span>
                </div>
                <input 
                  type="range" min="5" max="60" step="1" 
                  value={frameThreshold} onChange={handleFrameChange} disabled={!isWebcamActive} 
                />
              </div>
            </section>

            <section className="dashboard-card">
              <h2 className="card-title">Live Telemetry</h2>
              <div className="metrics-grid">
                <div className="metric-item">
                  <span className="metric-label">Signal</span>
                  <span id="face-status-val" className="metric-value placeholder">
                    {isWebcamActive ? "Awaiting Data" : "Offline"}
                  </span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">EAR Value</span>
                  <span id="ear-val" className="metric-value placeholder">—</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Frame Buffer</span>
                  <span id="frame-val" className="metric-value">0 / {frameThreshold}</span>
                </div>
                <div className="metric-item">
                  <span className="metric-label">Status</span>
                  <span id="status-val" className="metric-value placeholder">—</span>
                </div>
              </div>
            </section>

            <section className="dashboard-card">
              <h2 className="card-title">System Controls</h2>
              <div className="button-group">
                <button 
                  className={`btn ${isWebcamActive ? 'btn-stop' : 'btn-start'}`} 
                  onClick={toggleWebcam} disabled={isLoading}
                >
                  {isWebcamActive ? 'Stop Camera' : 'Start Camera'}
                </button>
                <button className="btn btn-outline" onClick={resetDrowsiness} disabled={!isWebcamActive}>
                  Reset State
                </button>
                <button className="btn btn-outline" onClick={handleTestAlarm} disabled={isLoading}>
                  Test Alarm Sequence
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
