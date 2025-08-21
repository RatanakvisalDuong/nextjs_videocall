'use client'

import React, { useEffect, useState } from 'react';
import { ImageMetadata } from '../../type/image_meta_data';
import { useSignaling } from '@/app/hook/useSignalling';
import { ImageGalleryProps } from '@/app/type/image_gallery';
import CallDialog from '../call_dialog/CallDialog';
import ImagePreviewDialog from '../image_preview/ImagePreview';

const ImageGallery: React.FC<ImageGalleryProps> = ({
  isOpen,
  images,
  onClose,
  onViewImage,
  onDownloadImage,
  onRefresh
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-4xl w-full mx-4 max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-black">Captured Images ({images.length})</h2>
          <div className="flex space-x-2">
            <button
              onClick={onRefresh}
              className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm"
            >
              🔄 Refresh
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1 bg-gray-500 hover:bg-gray-600 text-white rounded text-sm"
            >
              ✕ Close
            </button>
          </div>
        </div>

        {images.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No images captured yet. Click the camera button during a call to capture images.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {images.map((image) => (
              <div key={image.document_id} className="border rounded-lg p-3">
                <div className="mb-2">
                  <div className="text-sm font-medium truncate text-black">{image.image_id}</div>
                  <div className="text-xs text-gray-500">
                    {new Date(image.local_timestamp).toLocaleString()}
                  </div>
                  <div className="text-xs text-gray-500">
                    Size: {(image.file_size / 1024).toFixed(1)} KB
                  </div>
                </div>

                <div className="flex space-x-2">
                  <button
                    onClick={() => onViewImage(image.document_id)}
                    className="flex-1 px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-xs"
                  >
                    👁️ View
                  </button>
                  <button
                    onClick={() => onDownloadImage(image.document_id)}
                    className="flex-1 px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded text-xs"
                  >
                    💾 Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export interface VideoCallProps {
  onEndCall: () => void;
}

const VideoCall: React.FC<VideoCallProps> = ({ onEndCall }) => {
  const {
    localVideoRef,
    remoteVideoRef,
    localStream,
    remoteStream,
    isCallActive,
    isConnecting,
    connectionState,
    iceConnectionState,
    currentRoomId,
    startCall,
    joinCall,
    endCall,
    initializeMedia,
    captureRemoteImage,
    downloadImage,
    getImageDataUrl,
    getRoomImages,
    error,
    clearError
  } = useSignaling();

  const [showDialog, setShowDialog] = useState(false);
  const [showImageGallery, setShowImageGallery] = useState(false);
  const [capturedImages, setCapturedImages] = useState<ImageMetadata[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [joinRoomId, setJoinRoomId] = useState('');
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);

  // Audio/Video control states
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  // Initialize media on component mount
  useEffect(() => {
    initializeMedia().catch(console.error);
  }, [initializeMedia]);

  // Load images when call becomes active
  useEffect(() => {
    if (isCallActive && currentRoomId) {
      loadRoomImages();
    }
  });

  const handleStartCall = async () => {
    const roomId = await startCall();
    if (roomId) {
      setShowDialog(true);
    }
  };

  const handleJoinCall = async () => {
    if (joinRoomId.trim()) {
      const success = await joinCall(joinRoomId.trim());
      if (success) {
        setShowJoinDialog(false);
        setJoinRoomId('');
      }
    }
  };

  const handleEndCall = async () => {
    await endCall();
    onEndCall?.();
  };

  const handleCloseDialog = () => {
    setShowDialog(false);
    handleEndCall();
  };

  const handleCaptureImage = async () => {
    setIsCapturing(true);
    try {
      const imageDocId = await captureRemoteImage();
      if (imageDocId) {
        await loadRoomImages();
        alert('Image captured successfully!');
      }
    } catch (err) {
      console.error('Failed to capture image:', err);
    } finally {
      setIsCapturing(false);
    }
  };

  const loadRoomImages = async () => {
    try {
      const images = await getRoomImages();
      setCapturedImages(images);
    } catch (err) {
      console.error('Failed to load room images:', err);
    }
  };

  const handleViewImage = (imageDocId: string) => {
    setSelectedImageId(imageDocId);
    setShowImagePreview(true);
  };

  const handleDownloadImage = async (imageDocId: string) => {
    await downloadImage(imageDocId);
  };

  const handleCloseImagePreview = () => {
    setShowImagePreview(false);
    setSelectedImageId(null);
  };

  // Audio/Video control functions
  const toggleMute = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
        console.log(`🔊 Audio ${audioTrack.enabled ? 'unmuted' : 'muted'}`);
      }
    }
  };

  const toggleCamera = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
        console.log(`📹 Camera ${videoTrack.enabled ? 'on' : 'off'}`);
      }
    }
  };

  // Close dialog when call becomes active
  useEffect(() => {
    if (isCallActive && showDialog) {
      setShowDialog(false);
    }
  }, [isCallActive, showDialog]);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      {/* Remote video (fullscreen) */}
      <div className="absolute inset-0">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover"
        />
        {!remoteStream && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center text-white">
              <div className="text-6xl mb-4">📹</div>
              <p className="text-xl">
                {isConnecting ? 'Connecting...' : 'Waiting for remote video...'}
              </p>
              {connectionState && (
                <p className="text-sm mt-2">Connection: {connectionState}</p>
              )}
              {iceConnectionState && (
                <p className="text-sm">ICE: {iceConnectionState}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Local video (small, bottom right) */}
      <div className="absolute bottom-8 right-8 w-80 h-48 md:w-96 md:h-56">
        <div className="relative w-full h-full">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover rounded-lg border-2 border-white shadow-lg"
            style={{ transform: 'scaleX(-1)' }}
          />
          {isCameraOff && (
            <div className="absolute inset-0 bg-gray-800 rounded-lg flex items-center justify-center">
              <div className="text-white text-center">
                <div className="text-4xl mb-2">📹</div>
                <p className="text-sm">Camera Off</p>
              </div>
            </div>
          )}
          <span className="absolute bottom-2 left-2 bg-black bg-opacity-70 text-white px-3 py-1 rounded text-sm">
            You {isMuted && '🔇'} {isCameraOff && '📹❌'}
          </span>
        </div>
      </div>

      {/* Top controls */}
      <div className="absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/50 to-transparent">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-bold text-white">WebRTC Video Call</h1>

          <div className="flex items-center space-x-4">
            {/* Room ID display */}
            {currentRoomId && (
              <div className="text-white text-sm">
                Room: {currentRoomId.substring(0, 8)}...
              </div>
            )}

            {/* Call status */}
            <div className="text-white">
              {isCallActive && (
                <span className="inline-flex items-center">
                  <div className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></div>
                  Connected
                </span>
              )}
              {isConnecting && (
                <span className="inline-flex items-center">
                  <div className="w-2 h-2 bg-yellow-500 rounded-full mr-2 animate-pulse"></div>
                  Connecting...
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Call controls */}
      <div className="absolute bottom-4 left-4 right-4 flex justify-center">
        <div className="flex space-x-4 items-center">
          <button
            onClick={toggleMute}
            className={`px-4 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2 ${isMuted
              ? 'bg-red-500 hover:bg-red-600'
              : 'bg-gray-600 hover:bg-gray-700'
              } text-white`}
          >
            <span>{isMuted ? '🔇' : '🔊'}</span>
            <span className="hidden sm:inline">{isMuted ? 'Unmute' : 'Mute'}</span>
          </button>

          {/* Video control */}
          <button
            onClick={toggleCamera}
            className={`px-4 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2 ${isCameraOff
              ? 'bg-red-500 hover:bg-red-600'
              : 'bg-gray-600 hover:bg-gray-700'
              } text-white`}
          >
            <span>{isCameraOff ? '📹❌' : '📹'}</span>
            <span className="hidden sm:inline">{isCameraOff ? 'Camera On' : 'Camera Off'}</span>
          </button>
          {!isCallActive && !isConnecting && (
            <>
              <button
                onClick={handleStartCall}
                className="bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2 cursor-pointer"
              >
                <span>📞</span>
                <span>Start Call</span>
              </button>

              <button
                onClick={() => setShowJoinDialog(true)}
                className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2 cursor-pointer"
              >
                <span>🚪</span>
                <span>Join Call</span>
              </button>
            </>
          )}
          {isCallActive && (
            <>
              <button
                onClick={handleCaptureImage}
                disabled={isCapturing || !remoteStream}
                className="bg-purple-500 hover:bg-purple-600 disabled:bg-gray-500 text-white px-4 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2"
              >
                <span>📸</span>
                <span className="hidden sm:inline">{isCapturing ? 'Capturing...' : 'Capture'}</span>
              </button>

              {/* Image gallery */}
              <button
                onClick={() => setShowImageGallery(true)}
                className="bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2"
              >
                <span>🖼️</span>
                <span className="hidden sm:inline">Images ({capturedImages.length})</span>
              </button>
            </>
          )}

          {(isCallActive || isConnecting) && (
            <button
              onClick={handleEndCall}
              className="bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-full shadow-lg transition-all duration-200 flex items-center space-x-2 cursor-pointer"
            >
              <span>📞</span>
              <span>End Call</span>
            </button>
          )}
        </div>
      </div>

      {/* Error display */}
      {error && (
        <div className="absolute top-16 left-4 right-4 bg-red-500 text-white p-3 rounded-lg">
          <div className="flex justify-between items-center">
            <span>{error}</span>
            <button
              onClick={clearError}
              className="ml-2 text-white hover:text-gray-200"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Join Call Dialog */}
      {showJoinDialog && (
        <div className="fixed inset-0 bg-black/50 bg-opacity-75 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h2 className="text-xl font-bold mb-4 text-black">Join Call</h2>
            <p className="mb-4 text-gray-600">Enter the Room ID to join an existing call:</p>

            <div className="flex items-center space-x-2 mb-4">
              <input
                type="text"
                value={joinRoomId}
                onChange={(e) => setJoinRoomId(e.target.value)}
                placeholder="Enter Room ID"
                className="flex-1 p-2 border border-gray-300 rounded text-black"
                onKeyPress={(e) => e.key === 'Enter' && handleJoinCall()}
              />
              <button
                onClick={handleJoinCall}
                disabled={!joinRoomId.trim()}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 text-white rounded"
              >
                Join
              </button>
            </div>

            <div className="flex justify-end space-x-2">
              <button
                onClick={() => setShowJoinDialog(false)}
                className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Call ID Dialog */}
      <CallDialog
        isOpen={showDialog}
        callId={currentRoomId || ''}
        onClose={handleCloseDialog}
      />

      {/* Image Gallery */}
      <ImageGallery
        isOpen={showImageGallery}
        images={capturedImages}
        onClose={() => setShowImageGallery(false)}
        onViewImage={handleViewImage}
        onDownloadImage={handleDownloadImage}
        onRefresh={loadRoomImages}
      />

      {/* Image Preview Dialog */}
      <ImagePreviewDialog
        isOpen={showImagePreview}
        imageDocId={selectedImageId}
        onClose={handleCloseImagePreview}
        getImageDataUrl={getImageDataUrl}
      />
    </div>
  );
};

export default VideoCall;