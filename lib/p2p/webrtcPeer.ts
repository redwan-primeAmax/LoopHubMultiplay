import { encodeSignalToken, decodeSignalToken, CompactSignalPayload } from './sdpCodec';

export interface WebRtcGatherOptions {
  usePublicStun?: boolean;
  gatherTimeoutMs?: number;
}

function buildIceConfig(usePublicStun?: boolean): RTCConfiguration {
  // Empty iceServers guarantees 100% offline local WiFi / Hotspot host candidate gathering.
  // Optional STUN helps behind strict symmetric WiFi NATs when internet is also available.
  if (usePublicStun) {
    return {
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      iceCandidatePoolSize: 2,
    };
  }
  return { iceServers: [] };
}

export async function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 950
): Promise<RTCSessionDescription> {
  if (pc.iceGatheringState === 'complete' && pc.localDescription) {
    return pc.localDescription;
  }

  return new Promise<RTCSessionDescription>((resolve, reject) => {
    let settled = false;
    let candidateTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (candidateTimer) clearTimeout(candidateTimer);
      if (hardTimer) clearTimeout(hardTimer);
      pc.removeEventListener('icegatheringstatechange', onStateChange);
      pc.removeEventListener('icecandidate', onCandidate);

      if (pc.localDescription) {
        resolve(pc.localDescription);
      } else {
        reject(new Error('Failed to gather local network ICE candidates.'));
      }
    };

    const onStateChange = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };

    const onCandidate = (ev: RTCPeerConnectionIceEvent) => {
      if (!ev.candidate) {
        finish();
        return;
      }
      // Once at least one local candidate is found, cap wait time so offline hotspot stays snappy
      if (!candidateTimer) {
        candidateTimer = setTimeout(finish, timeoutMs);
      }
    };

    pc.addEventListener('icegatheringstatechange', onStateChange);
    pc.addEventListener('icecandidate', onCandidate);
    hardTimer = setTimeout(finish, timeoutMs + 700);
  });
}

export interface PendingHostInvite {
  inviteId: string;
  pc: RTCPeerConnection;
  channel: RTCDataChannel;
  fastChannel: RTCDataChannel;
  offerToken: string;
  sdp: string;
}

export async function createHostOffer(
  params: {
    inviteId: string;
    roomCode: string;
    hostName: string;
    gameId: string;
  },
  options?: WebRtcGatherOptions
): Promise<PendingHostInvite> {
  if (typeof RTCPeerConnection === 'undefined') {
    throw new Error('WebRTC is not supported in this browser.');
  }

  const pc = new RTCPeerConnection(buildIceConfig(options?.usePublicStun));
  const channel = pc.createDataChannel('lanplay-sync', { ordered: true });
  const fastChannel = pc.createDataChannel('lanplay-fast', {
    ordered: false,
    maxRetransmits: 0,
  });

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const completeDesc = await waitForIceGathering(pc, options?.gatherTimeoutMs ?? 900);

  const offerToken = encodeSignalToken({
    t: 'o',
    s: completeDesc.sdp,
    r: params.roomCode,
    h: params.hostName,
    g: params.gameId,
    i: params.inviteId,
  });

  return {
    inviteId: params.inviteId,
    pc,
    channel,
    fastChannel,
    offerToken,
    sdp: completeDesc.sdp,
  };
}

export interface GuestAnswerSession {
  pc: RTCPeerConnection;
  answerToken: string;
  offerMeta: CompactSignalPayload;
  waitForChannel: () => Promise<RTCDataChannel>;
  getFastChannel: () => RTCDataChannel | null;
  onFastChannel: (cb: (dc: RTCDataChannel) => void) => void;
}

export async function acceptOfferCreateAnswer(
  offerToken: string,
  guestName: string,
  options?: WebRtcGatherOptions
): Promise<GuestAnswerSession> {
  if (typeof RTCPeerConnection === 'undefined') {
    throw new Error('WebRTC is not supported in this browser.');
  }

  const decoded = decodeSignalToken(offerToken);
  if (decoded.t !== 'o') {
    throw new Error('That code is an Answer, not a Host Invite Offer.');
  }

  const pc = new RTCPeerConnection(buildIceConfig(options?.usePublicStun));
  let fastDc: RTCDataChannel | null = null;
  let fastCb: ((dc: RTCDataChannel) => void) | null = null;

  const channelPromise = new Promise<RTCDataChannel>((resolve, reject) => {
    let resolved = false;
    const timer = setTimeout(() => {
      if (!resolved) {
        reject(new Error('Timed out waiting for Host to accept your Answer code.'));
      }
    }, 180000);

    pc.ondatachannel = (event) => {
      const dc = event.channel;
      if (dc.label === 'lanplay-fast') {
        fastDc = dc;
        if (dc.readyState === 'open') {
          fastCb?.(dc);
        } else {
          dc.onopen = () => fastCb?.(dc);
        }
        return;
      }
      if (dc.readyState === 'open') {
        resolved = true;
        clearTimeout(timer);
        resolve(dc);
      } else {
        dc.onopen = () => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            resolve(dc);
          }
        };
      }
    };
  });

  await pc.setRemoteDescription({ type: 'offer', sdp: decoded.s });
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  const completeDesc = await waitForIceGathering(pc, options?.gatherTimeoutMs ?? 900);

  const answerToken = encodeSignalToken({
    t: 'a',
    s: completeDesc.sdp,
    r: decoded.r,
    p: guestName,
    i: decoded.i,
  });

  return {
    pc,
    answerToken,
    offerMeta: decoded,
    waitForChannel: () => channelPromise,
    getFastChannel: () => fastDc,
    onFastChannel: (cb) => {
      fastCb = cb;
      if (fastDc && fastDc.readyState === 'open') {
        cb(fastDc);
      }
    },
  };
}

export async function finalizeHostWithAnswer(
  invite: PendingHostInvite,
  answerToken: string
): Promise<{ channel: RTCDataChannel; fastChannel: RTCDataChannel; guestName: string }> {
  const decoded = decodeSignalToken(answerToken);
  if (decoded.t !== 'a') {
    throw new Error('Expected a Guest Answer code, got an Offer.');
  }
  if (decoded.i && decoded.i !== invite.inviteId) {
    throw new Error('This Answer code belongs to a different invite slot.');
  }

  await invite.pc.setRemoteDescription({ type: 'answer', sdp: decoded.s });

  await new Promise<void>((resolve, reject) => {
    if (invite.channel.readyState === 'open') {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      reject(new Error('Could not open direct WiFi/Hotspot link. Ensure both devices are on the same network.'));
    }, 12000);

    invite.channel.onopen = () => {
      clearTimeout(timer);
      resolve();
    };
    invite.channel.onerror = () => {
      clearTimeout(timer);
      reject(new Error('WebRTC DataChannel failed to open.'));
    };
  });

  return {
    channel: invite.channel,
    fastChannel: invite.fastChannel,
    guestName: decoded.p || 'Player',
  };
}
