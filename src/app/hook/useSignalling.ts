/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Signaling } from './useWebRTC';
import { ImageMetadata } from '../type/image_meta_data';
import { UseSignalingReturn } from '../type/use_signaling_return';
import { SignalingCallbacks } from '../type/signalling_callback';


export const useSignaling = (): UseSignalingReturn => {
  // Refs for video elements - Fix: Explicitly type without null
  const localVideoRef = useRef<HTMLVideoElement>(null!);
  const remoteVideoRef = useRef<HTMLVideoElement>(null!);
  
  // Signaling instance
  const signalingRef = useRef<Signaling | null>(null);
  
  // State
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState | null>(null);
  const [iceConnectionState, setIceConnectionState] = useState<RTCIceConnectionState | null>(null);
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize signaling instance
  useEffect(() => {
    const callbacks: SignalingCallbacks = {
      onAddRemoteStream: (stream: MediaStream) => {
        console.log('🎥 Remote stream added');
        setRemoteStream(stream);
        setIsCallActive(true);
        setIsConnecting(false);
      },
      onRemoveRemoteStream: () => {
        console.log('🎥 Remote stream removed');
        setRemoteStream(null);
        setIsCallActive(false);
        setIsConnecting(false);
      },
      onConnectionStateChange: (state: RTCPeerConnectionState) => {
        setConnectionState(state);
        if (state === 'connected') {
          setIsConnecting(false);
          setIsCallActive(true);
        } else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
          setIsCallActive(false);
          setIsConnecting(false);
        }
      },
      onIceConnectionStateChange: (state: RTCIceConnectionState) => {
        setIceConnectionState(state);
        if (state === 'connected' || state === 'completed') {
          setIsConnecting(false);
        } else if (state === 'disconnected' || state === 'failed' || state === 'closed') {
          setIsCallActive(false);
          setIsConnecting(false);
        }
      }
    };

    signalingRef.current = new Signaling(callbacks);

    return () => {
      if (signalingRef.current) {
        signalingRef.current.hangUp();
      }
    };
  }, []);

  // Initialize media
  const initializeMedia = useCallback(async (): Promise<void> => {
    try {
      setError(null);
      if (!localVideoRef.current || !remoteVideoRef.current || !signalingRef.current) {
        throw new Error('Video elements or signaling not ready');
      }

      await signalingRef.current.openUserMedia(
        localVideoRef.current,
        remoteVideoRef.current
      );
      
      setLocalStream(signalingRef.current.getLocalStream());
      console.log('📷 Media initialized successfully');
    } catch (err: any) {
      const errorMessage = `Failed to initialize media: ${err.message}`;
      setError(errorMessage);
      console.error(errorMessage);
      throw err;
    }
  }, []);

  // Close media
  const closeMedia = useCallback(async (): Promise<void> => {
    try {
      if (signalingRef.current) {
        await signalingRef.current.closeUserMedia();
        setLocalStream(null);
      }
    } catch (err: any) {
      console.error('Error closing media:', err);
    }
  }, []);

  // Start a new call
  const startCall = useCallback(async (): Promise<string | null> => {
    try {
      setError(null);
      setIsConnecting(true);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      // Initialize media if not already done
      if (!localStream) {
        await initializeMedia();
      }

      const roomId = await signalingRef.current.createRoom();
      if (roomId) {
        setCurrentRoomId(roomId);
        console.log(`📞 Call started with room ID: ${roomId}`);
      } else {
        throw new Error('Failed to create room');
      }
      
      return roomId;
    } catch (err: any) {
      const errorMessage = `Failed to start call: ${err.message}`;
      setError(errorMessage);
      setIsConnecting(false);
      console.error(errorMessage);
      return null;
    }
  }, [localStream, initializeMedia]);

  // Join an existing call
  const joinCall = useCallback(async (roomId: string): Promise<boolean> => {
    try {
      setError(null);
      setIsConnecting(true);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      // Initialize media if not already done
      if (!localStream) {
        await initializeMedia();
      }

      const success = await signalingRef.current.joinRoom(roomId);
      if (success) {
        setCurrentRoomId(roomId);
        console.log(`📞 Joined call with room ID: ${roomId}`);
      } else {
        setIsConnecting(false);
        throw new Error('Failed to join room');
      }
      
      return success;
    } catch (err: any) {
      const errorMessage = `Failed to join call: ${err.message}`;
      setError(errorMessage);
      setIsConnecting(false);
      console.error(errorMessage);
      return false;
    }
  }, [localStream, initializeMedia]);

  // End the call
  const endCall = useCallback(async (): Promise<void> => {
    try {
      if (signalingRef.current) {
        await signalingRef.current.hangUp();
      }
      
      setLocalStream(null);
      setRemoteStream(null);
      setIsCallActive(false);
      setIsConnecting(false);
      setCurrentRoomId(null);
      setConnectionState(null);
      setIceConnectionState(null);
      
      console.log('📴 Call ended');
    } catch (err: any) {
      console.error('Error ending call:', err);
    }
  }, []);

  // Capture remote user image
  const captureRemoteImage = useCallback(async (): Promise<string | null> => {
    try {
      setError(null);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      if (!isCallActive || !remoteStream) {
        throw new Error('No active call or remote stream available');
      }

      const imageDocId = await signalingRef.current.takeCustomerPicture();
      console.log(`📸 Image captured with ID: ${imageDocId}`);
      return imageDocId;
    } catch (err: any) {
      const errorMessage = `Failed to capture image: ${err.message}`;
      setError(errorMessage);
      console.error(errorMessage);
      return null;
    }
  }, [isCallActive, remoteStream]);

  // Download image
  const downloadImage = useCallback(async (imageDocId: string): Promise<void> => {
    try {
      setError(null);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      await signalingRef.current.downloadRoomImage(imageDocId);
    } catch (err: any) {
      const errorMessage = `Failed to download image: ${err.message}`;
      setError(errorMessage);
      console.error(errorMessage);
    }
  }, []);

  // View image in new tab
  const viewImageInNewTab = useCallback(async (imageDocId: string): Promise<void> => {
    try {
      setError(null);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      await signalingRef.current.viewImageInNewTab(imageDocId);
    } catch (err: any) {
      const errorMessage = `Failed to view image: ${err.message}`;
      setError(errorMessage);
      console.error(errorMessage);
    }
  }, []);

  // Get room images
  const getRoomImages = useCallback(async (): Promise<ImageMetadata[]> => {
    try {
      setError(null);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      return await signalingRef.current.getRoomImages();
    } catch (err: any) {
      const errorMessage = `Failed to get room images: ${err.message}`;
      setError(errorMessage);
      console.error(errorMessage);
      return [];
    }
  }, []);

  // Get image data URL
  const getImageDataUrl = useCallback(async (imageDocId: string): Promise<string | null> => {
    try {
      setError(null);
      
      if (!signalingRef.current) {
        throw new Error('Signaling not initialized');
      }

      return await signalingRef.current.getImageDataUrl(imageDocId);
    } catch (err: any) {
      const errorMessage = `Failed to get image data: ${err.message}`;
      setError(errorMessage);
      console.error(errorMessage);
      return null;
    }
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Update current room ID when signaling changes
  useEffect(() => {
    if (signalingRef.current) {
      const roomId = signalingRef.current.getCurrentRoomId();
      setCurrentRoomId(roomId);
    }
  }, [isCallActive]);

  return {
    // Video refs
    localVideoRef,
    remoteVideoRef,
    
    // Stream states
    localStream,
    remoteStream,
    
    // Call states
    isCallActive,
    isConnecting,
    connectionState,
    iceConnectionState,
    
    // Room info
    currentRoomId,
    
    // Call methods
    startCall,
    joinCall,
    endCall,
    
    // Media methods
    initializeMedia,
    closeMedia,
    
    // Image capture methods
    captureRemoteImage,
    downloadImage,
    viewImageInNewTab,
    getRoomImages,
    getImageDataUrl,
    
    // Utility
    error,
    clearError
  };
};