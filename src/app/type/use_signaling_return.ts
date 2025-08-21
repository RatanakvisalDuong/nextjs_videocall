import { ImageMetadata } from "./image_meta_data";

export interface UseSignalingReturn {
  // Video elements refs - Fix: Remove null union type
  localVideoRef: React.RefObject<HTMLVideoElement>;
  remoteVideoRef: React.RefObject<HTMLVideoElement>;
  
  // Stream states
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  
  // Call states
  isCallActive: boolean;
  isConnecting: boolean;
  connectionState: RTCPeerConnectionState | null;
  iceConnectionState: RTCIceConnectionState | null;
  
  // Room info
  currentRoomId: string | null;
  
  // Call methods
  startCall: () => Promise<string | null>;
  joinCall: (roomId: string) => Promise<boolean>;
  endCall: () => Promise<void>;
  
  // Media methods
  initializeMedia: () => Promise<void>;
  closeMedia: () => Promise<void>;
  
  // Image capture methods
  captureRemoteImage: () => Promise<string | null>;
  downloadImage: (imageDocId: string) => Promise<void>;
  viewImageInNewTab: (imageDocId: string) => Promise<void>;
  getRoomImages: () => Promise<ImageMetadata[]>;
  getImageDataUrl: (imageDocId: string) => Promise<string | null>;
  
  // Utility
  error: string | null;
  clearError: () => void;
}