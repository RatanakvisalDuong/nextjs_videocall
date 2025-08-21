export interface SignalingCallbacks {
  onAddRemoteStream?: (stream: MediaStream) => void;
  onRemoveRemoteStream?: () => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onIceConnectionStateChange?: (state: RTCIceConnectionState) => void;
}