# SIDRA (سِدْرَة) — Personal Shia Audio Sanctuary

A dark, crimson-accented personal audio player built with **React Native (Expo + TypeScript + NativeWind)** and a **Node.js + Express + MongoDB** backend, tailored for **Quran, Ziyarah, Surah, Dua, Munajaat, Manqabat, Nauha, and Marsiya**.

---

## Project Structure

- `backend/` — Node.js + Express + TypeScript + Mongoose + Multer + `ffmpeg-static` / `yt-dlp`
- `mobile/` — React Native (Expo SDK 58) + TypeScript + NativeWind v4 + `expo-av`

---

## 1. Backend Setup (`backend/`)

1. Copy `.env.example` to `.env`:
   ```powershell
   copy backend\.env.example backend\.env
   ```
2. Paste your **MongoDB Atlas 512 MB Free Tier** connection string into `backend/.env`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/sidra?retryWrites=true&w=majority
   ```
3. *(Optional for Social Video URL -> MP3)* Install `yt-dlp` on Windows:
   ```powershell
   winget install yt-dlp
   ```
   *(Local MP4 file conversion works out of the box via bundled `ffmpeg-static`.)*
4. Start the backend server:
   ```powershell
   cd backend
   npm.cmd run dev
   ```
   API runs at `http://localhost:5000` (health check: `GET /api/health`).

---

## 2. Mobile App Setup (`mobile/`) — Android Studio

1. Start an Android Emulator from **Android Studio** (or connect an Android phone via USB).
2. Run the app:
   ```powershell
   cd mobile
   npx.cmd expo run:android
   ```
   *(Or `npx.cmd expo start` and press `a` to launch in Android Emulator.)*
3. In the **Profile** tab of the app:
   - On Android Emulator, the default backend URL `http://10.0.2.2:5000` connects directly to your PC's `localhost:5000`.
   - On a physical phone over Wi-Fi, set the Backend Server URL to `http://<YOUR_PC_LAN_IP>:5000`.
