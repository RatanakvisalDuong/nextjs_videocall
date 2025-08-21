'use client'

import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getFirestore } from "firebase/firestore/lite";
import VideoCall from "./components/videocall/VideoCall";
import { useState } from "react";

export default function Home() {
  const [showVideoCall, setShowVideoCall] = useState(true);

  const handleEndCall = () => {
    // You can add logic here to return to a landing page
    // For now, we'll just reload the page
    window.location.reload();
  };

  return (
    <div className="min-h-screen">
      {showVideoCall ? (
        <VideoCall onEndCall={handleEndCall} />
      ) : (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
          <div className="text-center">
            <h1 className="text-3xl font-bold mb-4">WebRTC Video Call</h1>
            <button
              onClick={() => setShowVideoCall(true)}
              className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-3 rounded-lg"
            >
              Start Video Call
            </button>
          </div>
        </div>
      )}
    </div>
  );
}