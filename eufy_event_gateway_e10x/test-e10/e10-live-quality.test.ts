import { test } from "node:test";
import assert from "node:assert/strict";
import { doorbellRtcAnswer, doorbellRtcOffer } from "../src/stream/doorbell-rtc-offer.ts";
import { nvrLiveCommand } from "../src/stream/nvr-live-control-protocol.ts";

const FINGERPRINT = Array.from({ length: 32 }, () => "AB").join(":");

/** A fake E10-shaped offer: video then an SCTP data section, bundled. */
function offer(dataFirst = false): string {
  const session = ["v=0", "o=- 1 2 IN IP4 127.0.0.1", "s=-", "t=0 0", "a=group:BUNDLE 0 1",
    "a=ice-ufrag:abcd", "a=ice-pwd:abcdefghijklmnopqrstuvwxyz", `a=fingerprint:sha-256 ${FINGERPRINT}`, "a=setup:actpass"];
  const video = ["m=video 9 UDP/TLS/RTP/SAVPF 96", "c=IN IP4 0.0.0.0", `a=mid:${dataFirst ? 1 : 0}`, "a=sendonly", "a=rtcp-mux",
    "a=rtpmap:96 H264/90000", "a=fmtp:96 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f"];
  const data = ["m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "c=IN IP4 0.0.0.0", `a=mid:${dataFirst ? 0 : 1}`, "a=sctp-port:5000"];
  return [...session, ...(dataFirst ? [...data, ...video] : [...video, ...data])].join("\r\n") + "\r\n";
}

/** Build a local answer with the given sections, as the peer library would. */
function localAnswer(sections: string[][]): string {
  return ["v=0", "o=- 3 4 IN IP4 127.0.0.1", "s=-", "t=0 0", "a=group:BUNDLE x", ...sections.flat()].join("\r\n") + "\r\n";
}

test("default keeps the established video-only offer and rejects the data section", () => {
  const checked = doorbellRtcOffer(offer());
  assert.equal(checked.dataMid, undefined);
  assert.ok(!checked.sdp.includes("m=application"));
  assert.ok(checked.sdp.includes("a=group:BUNDLE 0\r\n"));
  const answer = doorbellRtcAnswer(checked, localAnswer([["m=video 9 UDP/TLS/RTP/SAVPF 96", "a=mid:0", "a=recvonly"]]));
  assert.ok(answer.includes("m=application 0 UDP/DTLS/SCTP webrtc-datachannel"));
  assert.ok(answer.includes("a=group:BUNDLE 0\r\n"));
});

test("live quality keeps the data section, bundled, in offer order", () => {
  const checked = doorbellRtcOffer(offer(), true);
  assert.equal(checked.dataMid, "1");
  assert.equal(checked.dataIndex, 1);
  assert.ok(checked.sdp.includes("a=group:BUNDLE 0 1\r\n"));
  assert.ok(checked.sdp.indexOf("m=video") < checked.sdp.indexOf("m=application"));
  assert.ok(!checked.sdp.includes("a=setup:actpass"));
  const answer = doorbellRtcAnswer(checked, localAnswer([
    ["m=video 9 UDP/TLS/RTP/SAVPF 96", "a=mid:0", "a=recvonly"],
    ["m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "a=mid:1", "a=sctp-port:5000"]]));
  assert.ok(answer.includes("a=group:BUNDLE 0 1\r\n"));
  assert.ok(answer.includes("m=application 9 UDP/DTLS/SCTP webrtc-datachannel"));
  assert.ok(!answer.includes("m=application 0"));
  assert.ok(answer.indexOf("m=video") < answer.indexOf("m=application"));
});

test("live quality keeps offer order when the data section comes first", () => {
  const checked = doorbellRtcOffer(offer(true), true);
  assert.equal(checked.dataIndex, 0);
  assert.ok(checked.sdp.includes("a=group:BUNDLE 0 1\r\n"));
  assert.ok(checked.sdp.indexOf("m=application") < checked.sdp.indexOf("m=video"));
  const answer = doorbellRtcAnswer(checked, localAnswer([
    ["m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "a=mid:0"],
    ["m=video 9 UDP/TLS/RTP/SAVPF 96", "a=mid:1", "a=recvonly"]]));
  assert.ok(answer.indexOf("m=application") < answer.indexOf("m=video"));
});

test("an answer missing the kept data section is refused", () => {
  const checked = doorbellRtcOffer(offer(), true);
  assert.throws(() => doorbellRtcAnswer(checked, localAnswer([["m=video 9 UDP/TLS/RTP/SAVPF 96", "a=mid:0"]])));
});

test("an offer without a data section still works with live quality on", () => {
  const plain = offer().split("\r\n m=application")[0]!;
  const noData = plain.slice(0, plain.indexOf("m=application")).replace("a=group:BUNDLE 0 1", "a=group:BUNDLE 0");
  const checked = doorbellRtcOffer(noData, true);
  assert.equal(checked.dataMid, undefined);
  assert.ok(checked.sdp.includes("a=group:BUNDLE 0\r\n"));
});

test("the 2K request is the T8416 quality command 2730 with quality 3 on sensor 0", () => {
  const packet = nvrLiveCommand("admin-1", 1, 0, { kind: "quality", value: 3, sensor: 0 });
  assert.equal(packet.subarray(0, 4).toString(), "XZYH");
  assert.equal(packet.readUInt16LE(4), 1350);
  const body = JSON.parse(packet.subarray(16).toString());
  assert.deepEqual(body, { account_id: "admin-1", cmd: 2730, payload: { mode: -1, quality: 3, primary_view: -1, sensor: 0 } });
});

test("the offer shape line names kinds, bundle and ports but no keys or addresses", () => {
  const checked = doorbellRtcOffer(offer(), true);
  assert.ok(checked.shape);
  assert.match(checked.shape!, /bundle=video\+application/);
  assert.match(checked.shape!, /application\{port=9 own_ice=false own_fp=false setup=- candidates=0 sctp_port=5000/);
  assert.ok(!checked.shape!.includes("abcd") && !checked.shape!.includes("AB:AB") && !checked.shape!.includes("127.0.0.1"));
  assert.equal(doorbellRtcOffer(offer()).shape, undefined);
});
