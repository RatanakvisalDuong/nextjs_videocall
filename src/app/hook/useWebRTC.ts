import { db } from '../firebase/firebase';
import {
    collection,
    doc,
    setDoc,
    getDoc,
    onSnapshot,
    updateDoc,
    deleteDoc,
    addDoc,
    query,
    where,
    orderBy,
    getDocs,
    serverTimestamp
} from 'firebase/firestore';
import { ImageMetadata } from '../type/image_meta_data';
import { SignalingCallbacks } from '../type/signalling_callback';
import { stunServer } from '../data/stun_server';


export class Signaling {
    private peerConnection: RTCPeerConnection | null = null;
    private localStream: MediaStream | null = null;
    private remoteStream: MediaStream | null = null;
    private localVideoElement: HTMLVideoElement | null = null;
    private remoteVideoElement: HTMLVideoElement | null = null;

    private currentRoomId: string | null = null;
    private callbacks: SignalingCallbacks = {};

    private isRemoteDescriptionSet = false;
    private pendingCandidates: RTCIceCandidate[] = [];

    // Unsubscribe functions for Firestore listeners
    private unsubscribeRoom: (() => void) | null = null;
    private unsubscribeCandidates: (() => void) | null = null;

    constructor(callbacks?: SignalingCallbacks) {
        this.callbacks = callbacks || {};
    }

    /**
     * Open user media (camera + mic) and bind to video elements
     */
    async openUserMedia(
        localVideo: HTMLVideoElement,
        remoteVideo: HTMLVideoElement
    ): Promise<void> {
        try {
            const constraints: MediaStreamConstraints = {
                video: {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                },
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            };

            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            this.localStream = stream;
            this.localVideoElement = localVideo;
            this.remoteVideoElement = remoteVideo;

            localVideo.srcObject = stream;

            console.log(`📷 Local stream initialized with ${stream.getTracks().length} tracks`);
        } catch (error) {
            console.error('Error accessing media devices:', error);
            throw error;
        }
    }

    /**
     * Close user media and cleanup
     */
    async closeUserMedia(): Promise<void> {
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
            console.log(`📷 Local stream ended with ${this.localStream.getTracks().length} tracks`);
        }

        if (this.localVideoElement) {
            this.localVideoElement.srcObject = null;
        }

        this.localStream = null;
    }

    /**
     * Create a new room (caller)
     */
    async createRoom(): Promise<string | null> {
        try {
            // ** Create new reference in collection rooms
            const roomRef = doc(collection(db, 'rooms'));

            // ** Create PeerConnection with proper configuration with the stun servers
            this.peerConnection = new RTCPeerConnection(stunServer);

            // ** Add local media like video and audio
            if (this.localStream) {
                this.localStream.getTracks().forEach(track => {
                    this.peerConnection!.addTrack(track, this.localStream!);
                });
            }

            // ** Handle remote media like video and audio
            this.peerConnection.ontrack = (event: RTCTrackEvent) => {
                console.log(`🎥 Got remote track: ${event.track.kind}`);

                if (event.streams.length > 0) {
                    this.remoteStream = event.streams[0];
                    if (this.remoteVideoElement) {
                        this.remoteVideoElement.srcObject = this.remoteStream;
                    }
                    this.callbacks.onAddRemoteStream?.(this.remoteStream);
                    console.log('✅ Remote stream assigned to renderer');
                }
            };

            // Handle connection state changes
            this.peerConnection.onconnectionstatechange = () => {
                const state = this.peerConnection!.connectionState;
                console.log(`🔗 Connection state: ${state}`);
                this.callbacks.onConnectionStateChange?.(state);
            };

            this.peerConnection.oniceconnectionstatechange = () => {
                const state = this.peerConnection!.iceConnectionState;
                console.log(`🧊 ICE connection state: ${state}`);
                this.callbacks.onIceConnectionStateChange?.(state);
            };

            // ICE candidates
            this.peerConnection.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
                if (event.candidate) {
                    console.log('🧊 Got local ICE candidate');
                    addDoc(collection(roomRef, 'callerCandidates'), {
                        candidate: event.candidate.candidate,
                        sdpMid: event.candidate.sdpMid,
                        sdpMLineIndex: event.candidate.sdpMLineIndex
                    });
                }
            };

            // Create offer
            const offer = await this.peerConnection.createOffer();
            await this.peerConnection.setLocalDescription(offer);

            await setDoc(roomRef, {
                offer: {
                    sdp: offer.sdp,
                    type: offer.type
                }
            });

            // Listen for remote answer
            this.unsubscribeRoom = onSnapshot(roomRef, async (snapshot) => {
                const data = snapshot.data();

                if (snapshot.exists() && data && data.answer) {
                    const answer = data.answer;
                    const rtcAnswer = new RTCSessionDescription({
                        sdp: answer.sdp,
                        type: answer.type
                    });

                    if (!this.isRemoteDescriptionSet && this.peerConnection) {
                        await this.peerConnection.setRemoteDescription(rtcAnswer);
                        this.isRemoteDescriptionSet = true;
                        console.log("✅ Remote description set (answer)");
                        await this.addQueuedCandidates();
                    }
                }
            });

            // Listen for remote ICE candidates
            this.unsubscribeCandidates = onSnapshot(
                collection(roomRef, 'calleeCandidates'),
                (snapshot) => {
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === 'added') {
                            const data = change.doc.data();
                            if (data) {
                                this.safelyAddCandidate(new RTCIceCandidate({
                                    candidate: data.candidate,
                                    sdpMid: data.sdpMid,
                                    sdpMLineIndex: data.sdpMLineIndex
                                }));
                            }
                        }
                    });
                }
            );

            this.currentRoomId = roomRef.id;
            return roomRef.id;
        } catch (error) {
            console.error('Error creating room:', error);
            return null;
        }
    }

    /**
     * Join an existing room (callee)
     */
    async joinRoom(roomId: string): Promise<boolean> {
        try {
            const roomRef = doc(db, 'rooms', roomId);
            const roomSnapshot = await getDoc(roomRef);

            if (!roomSnapshot.exists()) {
                console.log(`❌ Room not found: ${roomId}`);
                return false;
            }

            // Create PeerConnection with proper configuration
            this.peerConnection = new RTCPeerConnection(stunServer);

            // Add local tracks
            if (this.localStream) {
                this.localStream.getTracks().forEach(track => {
                    this.peerConnection!.addTrack(track, this.localStream!);
                });
            }

            // Handle remote tracks
            this.peerConnection.ontrack = (event: RTCTrackEvent) => {
                console.log(`🎥 Got remote track: ${event.track.kind}`);

                if (event.streams.length > 0) {
                    this.remoteStream = event.streams[0];
                    if (this.remoteVideoElement) {
                        this.remoteVideoElement.srcObject = this.remoteStream;
                    }
                    this.callbacks.onAddRemoteStream?.(this.remoteStream);
                    console.log('✅ Remote stream assigned to renderer');
                }
            };

            // Handle connection state changes
            this.peerConnection.onconnectionstatechange = () => {
                const state = this.peerConnection!.connectionState;
                console.log(`🔗 Connection state: ${state}`);
                this.callbacks.onConnectionStateChange?.(state);
            };

            this.peerConnection.oniceconnectionstatechange = () => {
                const state = this.peerConnection!.iceConnectionState;
                console.log(`🧊 ICE connection state: ${state}`);
                this.callbacks.onIceConnectionStateChange?.(state);
            };

            // ICE candidates
            this.peerConnection.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
                if (event.candidate) {
                    console.log('🧊 Got local ICE candidate');
                    addDoc(collection(roomRef, 'calleeCandidates'), {
                        candidate: event.candidate.candidate,
                        sdpMid: event.candidate.sdpMid,
                        sdpMLineIndex: event.candidate.sdpMLineIndex
                    });
                }
            };

            // Set remote offer
            const offerData = roomSnapshot.data();
            if (!offerData || !offerData.offer) {
                console.log('❌ No offer found in room');
                return false;
            }

            const offer = offerData.offer;
            await this.peerConnection.setRemoteDescription(
                new RTCSessionDescription({
                    sdp: offer.sdp,
                    type: offer.type
                })
            );
            this.isRemoteDescriptionSet = true;
            console.log("✅ Remote description set (offer)");
            await this.addQueuedCandidates();

            // Create answer
            const answer = await this.peerConnection.createAnswer();
            await this.peerConnection.setLocalDescription(answer);

            await updateDoc(roomRef, {
                answer: {
                    sdp: answer.sdp,
                    type: answer.type
                }
            });

            // Listen for remote ICE candidates
            this.unsubscribeCandidates = onSnapshot(
                collection(roomRef, 'callerCandidates'),
                (snapshot) => {
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === 'added') {
                            const data = change.doc.data();
                            if (data) {
                                this.safelyAddCandidate(new RTCIceCandidate({
                                    candidate: data.candidate,
                                    sdpMid: data.sdpMid,
                                    sdpMLineIndex: data.sdpMLineIndex
                                }));
                            }
                        }
                    });
                }
            );

            this.currentRoomId = roomId;
            return true;
        } catch (error) {
            console.error('❌ Error joining room:', error);
            return false;
        }
    }

    /**
     * Safely add ICE candidate (queue if remoteDescription not set yet)
     */
    private async safelyAddCandidate(candidate: RTCIceCandidate): Promise<void> {
        if (
            this.peerConnection &&
            this.isRemoteDescriptionSet &&
            this.peerConnection.signalingState !== 'closed'
        ) {
            try {
                await this.peerConnection.addIceCandidate(candidate);
                console.log('✅ Added ICE candidate immediately');
            } catch (error) {
                console.log('❌ Error adding ICE candidate:', error);
            }
        } else {
            this.pendingCandidates.push(candidate);
            console.log(`📝 Queued ICE candidate (${this.pendingCandidates.length})`);
        }
    }

    /**
     * Add queued ICE candidates once remote description is set
     */
    private async addQueuedCandidates(): Promise<void> {
        if (!this.peerConnection) return;

        for (const candidate of this.pendingCandidates) {
            try {
                await this.peerConnection.addIceCandidate(candidate);
                console.log('✅ Added queued ICE candidate');
            } catch (error) {
                console.log('❌ Error adding queued ICE candidate:', error);
            }
        }
        this.pendingCandidates = [];
    }

    /**
     * Hang up and cleanup
     */
    async hangUp(): Promise<void> {
        try {
            // Stop all tracks
            if (this.localStream) {
                this.localStream.getTracks().forEach(track => track.stop());
            }
            if (this.remoteStream) {
                this.remoteStream.getTracks().forEach(track => track.stop());
            }

            // Clear video elements
            if (this.localVideoElement) {
                this.localVideoElement.srcObject = null;
            }
            if (this.remoteVideoElement) {
                this.remoteVideoElement.srcObject = null;
            }

            // Close peer connection
            if (this.peerConnection) {
                this.peerConnection.close();
            }

            // Unsubscribe from Firestore listeners
            if (this.unsubscribeRoom) {
                this.unsubscribeRoom();
                this.unsubscribeRoom = null;
            }
            if (this.unsubscribeCandidates) {
                this.unsubscribeCandidates();
                this.unsubscribeCandidates = null;
            }

            // Reset state
            this.peerConnection = null;
            this.localStream = null;
            this.remoteStream = null;
            this.isRemoteDescriptionSet = false;
            this.pendingCandidates = [];
            this.currentRoomId = null;

            // Notify callback
            this.callbacks.onRemoveRemoteStream?.();

            console.log("📴 Call ended and cleaned up");
        } catch (error) {
            console.error("❌ Error during hangup:", error);
        }
    }

    /**
     * Take a picture of the remote user
     */
    async takeCustomerPicture(): Promise<string | null> {
        try {
            if (!this.remoteVideoElement || !this.remoteStream) {
                console.log('❌ No remote video stream available');
                throw new Error('No remote video stream available for capture');
            }

            if (!this.currentRoomId) {
                console.log('❌ No room ID available');
                throw new Error('No room ID available - must be in a call to capture images');
            }

            // Create canvas to capture frame
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('Could not get canvas context');
            }

            // Set smaller canvas size to reduce file size
            const maxWidth = 800;
            const maxHeight = 600;
            const videoWidth = this.remoteVideoElement.videoWidth || 640;
            const videoHeight = this.remoteVideoElement.videoHeight || 480;

            // Calculate scaled dimensions
            let scaledWidth = videoWidth;
            let scaledHeight = videoHeight;

            if (videoWidth > maxWidth || videoHeight > maxHeight) {
                const widthRatio = maxWidth / videoWidth;
                const heightRatio = maxHeight / videoHeight;
                const ratio = Math.min(widthRatio, heightRatio);

                scaledWidth = Math.floor(videoWidth * ratio);
                scaledHeight = Math.floor(videoHeight * ratio);
            }

            canvas.width = scaledWidth;
            canvas.height = scaledHeight;

            // Draw current video frame to canvas (scaled)
            ctx.drawImage(this.remoteVideoElement, 0, 0, scaledWidth, scaledHeight);

            // Convert to base64 with compression (JPEG with quality)
            const base64String = canvas.toDataURL('image/jpeg', 0.7).split(',')[1]; // 70% quality
            const imgSize = Math.round((base64String.length * 3) / 4);

            // Check if still too large
            if (base64String.length > 900000) { // ~900KB in base64 (which is ~675KB actual)
                // Try with lower quality
                const lowerQualityBase64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
                if (lowerQualityBase64.length > 900000) {
                    throw new Error('Image too large even after compression. Try capturing at a different time.');
                }
                return this.storeImage(lowerQualityBase64, 'image/jpeg', Math.round((lowerQualityBase64.length * 3) / 4));
            }

            return this.storeImage(base64String, 'image/jpeg', imgSize);
        } catch (error) {
            console.error('❌ Error capturing and storing picture:', error);
            throw error;
        }
    }

    // Helper method to store the image
    private async storeImage(base64String: string, contentType: string, fileSize: number): Promise<string> {
        const timestamp = Date.now();
        const imageId = `customer_${timestamp}`;

        console.log(`📸 Captured ${fileSize} bytes for room ${this.currentRoomId}`);

        const roomRef = doc(db, 'rooms', this.currentRoomId!);
        const imageDocRef = await addDoc(collection(roomRef, 'images'), {
            image_id: imageId,
            image_data: base64String,
            content_type: contentType,
            file_size: fileSize,
            captured_at: serverTimestamp(),
            local_timestamp: timestamp,
            capture_type: 'remote_user_snapshot',
            room_id: this.currentRoomId,
            captured_by: 'local_user'
        });

        console.log(`✅ Customer picture saved to room ${this.currentRoomId}`);
        console.log(`📍 Image Document ID: ${imageDocRef.id}`);

        return imageDocRef.id;
    }

    /**
     * Get image data URL from document ID
     */
    async getImageDataUrl(imageDocumentId: string): Promise<string | null> {
        try {
            if (!this.currentRoomId) {
                console.log('❌ No room ID available');
                return null;
            }

            const roomRef = doc(db, 'rooms', this.currentRoomId);
            const imageDoc = await getDoc(doc(collection(roomRef, 'images'), imageDocumentId));

            if (!imageDoc.exists()) {
                console.log(`❌ Image document not found: ${imageDocumentId}`);
                return null;
            }

            const data = imageDoc.data();
            const base64String = data.image_data as string;
            const contentType = data.content_type as string || 'image/png';

            return `data:${contentType};base64,${base64String}`;
        } catch (error) {
            console.error('❌ Error retrieving image:', error);
            return null;
        }
    }

    /**
     * Get image data URL for any room (static method)
     */
    static async getImageDataUrlForRoom(roomId: string, imageDocumentId: string): Promise<string | null> {
        try {
            const roomRef = doc(db, 'rooms', roomId);
            const imageDoc = await getDoc(doc(collection(roomRef, 'images'), imageDocumentId));

            if (!imageDoc.exists()) {
                console.log(`❌ Image document not found: ${imageDocumentId} in room ${roomId}`);
                return null;
            }

            const data = imageDoc.data();
            const base64String = data.image_data as string;
            const contentType = data.content_type as string || 'image/png';

            return `data:${contentType};base64,${base64String}`;
        } catch (error) {
            console.error('❌ Error retrieving image:', error);
            return null;
        }
    }

    /**
     * View image in new browser tab
     */
    async viewImageInNewTab(imageDocumentId: string): Promise<void> {
        try {
            const dataUrl = await this.getImageDataUrl(imageDocumentId);
            if (dataUrl) {
                window.open(dataUrl, '_blank');
                console.log('✅ Image opened in new tab');
            } else {
                console.log('❌ Could not get image data for viewing');
            }
        } catch (error) {
            console.error('❌ Error opening image:', error);
        }
    }

    /**
     * Download image to user's computer
     */
    async downloadRoomImage(imageDocumentId: string): Promise<void> {
        try {
            const dataUrl = await this.getImageDataUrl(imageDocumentId);
            if (!dataUrl) {
                console.log('❌ Could not get image data');
                return;
            }

            if (!this.currentRoomId) return;

            const roomRef = doc(db, 'rooms', this.currentRoomId);
            const imageDoc = await getDoc(doc(collection(roomRef, 'images'), imageDocumentId));
            const data = imageDoc.data();
            if (!data) return;

            const imageId = data.image_id as string;
            const timestamp = data.local_timestamp as number;
            const date = new Date(timestamp);

            // Create descriptive filename
            const fileName = `${imageId}_${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}_room-${this.currentRoomId}.png`;

            // Create download link
            const anchor = document.createElement('a');
            anchor.href = dataUrl;
            anchor.download = fileName;
            anchor.style.display = 'none';

            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);

            console.log(`✅ Image downloaded: ${fileName}`);
        } catch (error) {
            console.error('❌ Error downloading image:', error);
        }
    }

    /**
     * Get all images for the current room
     */
    async getRoomImages(): Promise<ImageMetadata[]> {
        try {
            if (!this.currentRoomId) {
                console.log('❌ No room ID available');
                return [];
            }

            const roomRef = doc(db, 'rooms', this.currentRoomId);

            // Option A: Simple query without where clause
            const q = query(
                collection(roomRef, 'images'),
                orderBy('captured_at', 'desc')
            );

            const querySnapshot = await getDocs(q);

            // Filter out null image_data in JavaScript instead of Firestore
            return querySnapshot.docs
                .filter(doc => doc.data().image_data != null)
                .map(doc => ({
                    document_id: doc.id,
                    room_id: this.currentRoomId!,
                    ...doc.data() as Omit<ImageMetadata, 'document_id' | 'room_id'>
                }));
        } catch (error) {
            console.error('❌ Error fetching room images:', error);
            return [];
        }
    }

    /**
     * Get current room ID
     */
    getCurrentRoomId(): string | null {
        return this.currentRoomId;
    }

    /**
     * Get local stream
     */
    getLocalStream(): MediaStream | null {
        return this.localStream;
    }

    /**
     * Get remote stream
     */
    getRemoteStream(): MediaStream | null {
        return this.remoteStream;
    }

    /**
     * Get peer connection
     */
    getPeerConnection(): RTCPeerConnection | null {
        return this.peerConnection;
    }
}