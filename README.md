# Driver Drowsiness Detector

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)
![TensorFlow (MediaPipe)](https://img.shields.io/badge/MediaPipe-FF6F00?style=for-the-badge&logo=tensorflow&logoColor=white)

A real-time, completely client-side Driver Drowsiness Detection system built with React, Vite, and Google MediaPipe Face Mesh. Designed as a college project demo, this application tracks facial landmarks through the user's webcam to accurately determine Eye Aspect Ratio (EAR) and warn the user via an active Synthesized Web Audio Alarm if they begin falling asleep at the wheel.

---

## 🚀 Features
- **Real-Time Detection:** Smooth 60FPS facial landmark mapping executed cleanly on the browser.
- **Privacy-First (No Backend):** All Deep Learning vision tasks and computations happen 100% on the frontend client (zero data sent to a server).
- **Responsive Dashboard UI:** Complete with active status signaling, real-time EAR counters, and live frame indicators.
- **Adjustable Sensitivity:** Clean slider controls to dynamically adjust EAR tolerance thresholds on the fly.
- **Synthesized Audio Alarm:** A native browser AudioContext synthesizer eliminates the need for `.mp3` files and mitigates autoplay security restrictions.

---

## 🛠️ Tech Stack
- **Frontend Framework:** React 18, Vite
- **Computer Vision Model:** `@mediapipe/tasks-vision` (Face Landmarker, WebAssembly/GPU accelerated)
- **Styling:** Pure Vanilla CSS, Flexbox Dashboard
- **Audio:** Native Web Audio API (`window.AudioContext`)

---

## ⚙️ Setup & Installation

**Prerequisites:** Ensure you have [Node.js](https://nodejs.org/) installed on your machine.

1. **Clone the repository or navigate to the project directory:**
   ```bash
   cd ip
   ```

2. **Install project dependencies:**
   ```bash
   npm install
   ```
   *(This downloads Vite, React, and MediaPipe.)*

3. **Start the local development server:**
   ```bash
   npm run dev
   ```

4. **Access the Application:**
   Open your browser and navigate to the URL provided by Vite, usually `http://localhost:5173`.

---

## 🧠 How It Works

### 1. Facial Landmark Tracking
The app uses Google's MediaPipe **Face Landmarker** to generate a 468-point 3D mesh mapped onto the user's face in real time. We securely request permission to access your webcam using `navigator.mediaDevices.getUserMedia()`. 

To process frames rapidly, we map the webcam to an invisible `<video>` tag, project it to a `<canvas>`, and use an optimized `requestAnimationFrame` loop that bypasses heavy React rendering closures.

### 2. Eye Aspect Ratio (EAR) Detection
From the 468-point dataset, we isolate 6 precise coordinate indices per eye (e.g., indices `[33, 160, 158, 133, 153, 144]` for the right eye). We calculate the exact Euclidean distances of the vertical eye lids vs the horizontal eye width:
`EAR = (Vertical_1 + Vertical_2) / (2.0 * Horizontal)`

If the average EAR drops below the designated threshold (default `0.25`), the app registers the eyes as "closed". 

### 3. Alarm & Threat Validation (The Frame Buffer)
Humans blink! If a single frame reads as "closed", the alarm does not immediately trigger. The application utilizes a **Consecutive Frames Tolerance** (default `20 frames`). 
- If the eyes stay continuously closed for 20 frames, the system concludes you are drowsy or asleep. 
- A massive red visual banner fires. 
- A loud, synthesized 880Hz Audio Tone pulses via the `window.AudioContext` API to wake you up.
- The moment your eyes open, the frame buffer zeroes out and the alarm is silenced instantly.

---

## 🧪 How to Test

1. Click the **Start Camera** button. Accept the browser webcam permission dialogue.
2. Ensure you are in a lit room; wait for your facial mesh (neon green/red eye trackers) to appear on the screen.
3. Observe the "EAR" signal value bouncing actively. 
4. **Test the Alarm Component:** Click the `Test Alarm 🔊` button any time to test the volume of the internal synthesizer.
5. **Simulate Drowsiness:** Close your eyes or blink extremely slowly and look at the "Violations" frame counter ticking up. Once it hits the maximum threshold, the red banner and alarm will automatically execute!
6. Use the **Reset Alert** button at any time to explicitly clear the state machine.

---

### End of Documentation
*Final iteration complete. Prepared for college viva presentation.*
