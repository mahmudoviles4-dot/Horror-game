import { PlayerNetState } from '../shared/types';
import { MultiplayerClient } from './netClient';

/**
 * WebRTC Proximity Voice Chat + Walkie-Talkie mode.
 * Signaling runs directly through our live WebSocket server (`webrtc_signal`).
 */
export class ProximityVoiceChat {
  private net: MultiplayerClient;
  private localId = '';
  private localStream: MediaStream | null = null;
  private peers = new Map<
    string,
    { pc: RTCPeerConnection; audio: HTMLAudioElement }
  >();
  private micEnabled = false;
  private walkieMode = false;
  private volume = 0.9;
  public isSpeaking = false;

  constructor(net: MultiplayerClient) {
    this.net = net;
  }

  setLocalPlayerId(id: string) {
    this.localId = id;
  }

  setOptions(micEnabled: boolean, walkieMode: boolean, volume: number) {
    this.walkieMode = walkieMode;
    this.volume = Math.max(0, Math.min(1, volume));
    if (micEnabled !== this.micEnabled) {
      this.micEnabled = micEnabled;
      if (micEnabled) {
        void this.enableMic();
      } else {
        this.disableMic();
      }
    }
  }

  private async enableMic() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      if (!this.localStream) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      }
      this.localStream.getAudioTracks().forEach((t) => (t.enabled = true));
      this.isSpeaking = true;

      for (const [, entry] of this.peers) {
        const senders = entry.pc.getSenders();
        this.localStream.getTracks().forEach((track) => {
          if (!senders.some((s) => s.track === track)) {
            entry.pc.addTrack(track, this.localStream!);
          }
        });
      }
    } catch {
      this.micEnabled = false;
      this.isSpeaking = false;
    }
  }

  private disableMic() {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => (t.enabled = false));
    }
    this.isSpeaking = false;
  }

  syncPeers(players: PlayerNetState[]) {
    if (!this.localId) return;
    const activeIds = new Set(
      players.filter((p) => p.connected && p.id !== this.localId).map((p) => p.id),
    );

    // Cleanup left peers
    for (const [id, entry] of this.peers) {
      if (!activeIds.has(id)) {
        entry.pc.close();
        entry.audio.srcObject = null;
        this.peers.delete(id);
      }
    }

    // Create connections (deterministic offerer: lower ID offers)
    for (const remoteId of activeIds) {
      if (!this.peers.has(remoteId)) {
        const shouldOffer = this.localId < remoteId;
        this.createPeer(remoteId, shouldOffer);
      }
    }
  }

  updateProximityVolumes(
    localPos: { x: number; z: number },
    players: PlayerNetState[],
  ) {
    for (const p of players) {
      const entry = this.peers.get(p.id);
      if (!entry) continue;
      if (this.walkieMode) {
        entry.audio.volume = this.volume;
      } else {
        const d = Math.hypot(localPos.x - p.x, localPos.z - p.z);
        const att = Math.max(0, 1 - d / 26);
        entry.audio.volume = att * att * this.volume;
      }
    }
  }

  async handleSignal(fromPlayerId: string, signal: Record<string, unknown>) {
    let entry = this.peers.get(fromPlayerId);
    if (!entry) {
      entry = this.createPeer(fromPlayerId, false);
    }
    const { pc } = entry;
    try {
      if (signal.sdp) {
        await pc.setRemoteDescription(
          new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit),
        );
        if ((signal.sdp as RTCSessionDescriptionInit).type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.net.send({
            type: 'webrtc_signal',
            targetPlayerId: fromPlayerId,
            signal: { sdp: pc.localDescription },
          });
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(
          new RTCIceCandidate(signal.candidate as RTCIceCandidateInit),
        );
      }
    } catch {
      // Ignore transient ICE negotiation errors
    }
  }

  private createPeer(remoteId: string, shouldOffer: boolean) {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    const audio = new Audio();
    audio.autoplay = true;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.ontrack = (ev) => {
      if (ev.streams[0]) {
        audio.srcObject = ev.streams[0];
        void audio.play().catch(() => {});
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.net.send({
          type: 'webrtc_signal',
          targetPlayerId: remoteId,
          signal: { candidate: ev.candidate },
        });
      }
    };

    const entry = { pc, audio };
    this.peers.set(remoteId, entry);

    if (shouldOffer) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          this.net.send({
            type: 'webrtc_signal',
            targetPlayerId: remoteId,
            signal: { sdp: pc.localDescription },
          });
        } catch {
          // Ignore renegotiation failures
        }
      };
    }

    return entry;
  }

  dispose() {
    for (const [, entry] of this.peers) {
      entry.pc.close();
      entry.audio.srcObject = null;
    }
    this.peers.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.isSpeaking = false;
  }
}
