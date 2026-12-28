import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Info,
  ListVideo,
  Play,
  Smartphone,
  X,
} from 'lucide-react';
import type { YouTubeLinkPlan, YouTubeUrlMode } from '../types/archive';

interface YouTubeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  urlMode: YouTubeUrlMode;
  onUrlModeChange: (mode: YouTubeUrlMode) => void;
  activePlan: YouTubeLinkPlan | null;
  activePlanTitle: string;
  initialView?: 'queue' | 'guide';
}

type ModalSection = 'queue' | 'guide';

export const BATCH_STORAGE_KEY = 'yeneungflix_batches_v1';
const MAX_STORED_SIGNATURES = 50;

export function computeQueueSignature(plan: YouTubeLinkPlan | null): string | null {
  if (!plan) return null;
  const ids = plan.exportBundle.videoIds;
  if (ids.length > 0) {
    let hash = 0x811c9dc5;
    const joined = ids.join(',');
    for (let i = 0; i < joined.length; i += 1) {
      hash ^= joined.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return `q_${ids.length}_${hash.toString(16)}`;
  }
  if (plan.playlistId) {
    return `pl_${plan.playlistId}`;
  }
  return null;
}

function loadBatchStore(): Record<string, Record<number, boolean>> {
  try {
    const raw = window.localStorage.getItem(BATCH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, Record<number, boolean>>;
  } catch {
    return {};
  }
}

function loadCheckedBatchesForSignature(signature: string | null): Record<number, boolean> {
  if (!signature) return {};
  const store = loadBatchStore();
  const entry = store[signature];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return {};
  const normalized: Record<number, boolean> = {};
  for (const [k, v] of Object.entries(entry)) {
    const idx = Number(k);
    if (Number.isFinite(idx) && v === true) {
      normalized[idx] = true;
    }
  }
  return normalized;
}

function saveCheckedBatchesForSignature(
  signature: string | null,
  batches: Record<number, boolean>
): void {
  if (!signature) return;
  try {
    const store = loadBatchStore();
    const cleaned: Record<number, boolean> = {};
    for (const [k, v] of Object.entries(batches)) {
      if (v) cleaned[Number(k)] = true;
    }
    if (Object.keys(cleaned).length === 0) {
      delete store[signature];
    } else {
      delete store[signature];
      store[signature] = cleaned;
    }
    const keys = Object.keys(store);
    if (keys.length > MAX_STORED_SIGNATURES) {
      for (const oldKey of keys.slice(0, keys.length - MAX_STORED_SIGNATURES)) {
        delete store[oldKey];
      }
    }
    window.localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota or access errors
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function YouTubeGuideModal({
  isOpen,
  onClose,
  urlMode,
  onUrlModeChange,
  activePlan,
  activePlanTitle,
  initialView = 'guide',
}: YouTubeGuideModalProps) {
  const queueSignature = computeQueueSignature(activePlan);
  const [section, setSection] = useState<ModalSection>(
    activePlan && initialView === 'queue' ? 'queue' : 'guide'
  );
  const [checkedBatches, setCheckedBatches] = useState<Record<number, boolean>>(() =>
    loadCheckedBatchesForSignature(queueSignature)
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSection(activePlan && initialView === 'queue' ? 'queue' : 'guide');
    setCheckedBatches(loadCheckedBatchesForSignature(queueSignature));
    setCopiedKey(null);
  }, [isOpen, activePlan, initialView, queueSignature]);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = async (key: string, value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    }
  };

  const toggleBatchChecked = (batchIndex: number) => {
    setCheckedBatches((prev) => {
      const next = {
        ...prev,
        [batchIndex]: !prev[batchIndex],
      };
      saveCheckedBatchesForSignature(queueSignature, next);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="YouTube 재생 안내 및 배치 큐"
      data-testid="youtube-guide-modal"
    >
      <div
        className="nf-fade-in fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="nf-modal-in relative z-10 w-full max-w-[680px] max-h-[88vh] bg-[#181818] text-white rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.9)]">
        <div className="bg-[#181818] px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2.5 sm:gap-3 shrink-0 border-b border-white/10">
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-[16px] font-extrabold text-white truncate">
              {section === 'queue' && activePlan ? activePlanTitle : 'YouTube 재생 안내'}
            </h2>
            <p className="text-[11.5px] sm:text-[12px] text-[#B3B3B3] truncate mt-0.5">
              {section === 'queue' && activePlan
                ? `${activePlan.strategyLabel} · 총 ${activePlan.totalVideos}편`
                : '3단계 공식 연결 · iOS/Android URL 모드 · 50편 배치 큐'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="창 닫기"
            data-testid="close-youtube-guide-btn"
            className="w-10 h-10 rounded-full bg-[#262626] hover:bg-[#363636] flex items-center justify-center text-white shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {activePlan && (
          <div className="bg-[#181818] px-4 sm:px-5 py-2.5 grid grid-cols-2 gap-2 shrink-0 border-b border-white/10">
            <button
              type="button"
              onClick={() => setSection('queue')}
              data-testid="modal-tab-queue"
              className={`min-h-[40px] px-2 rounded-[4px] text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 whitespace-nowrap ${
                section === 'queue'
                  ? 'bg-[#E50914] text-white'
                  : 'bg-[#262626] text-[#B3B3B3] hover:text-white'
              }`}
            >
              <ListVideo className="w-4 h-4 shrink-0" />
              <span className="truncate">큐 실행 · 내보내기</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('guide')}
              data-testid="modal-tab-guide"
              className={`min-h-[40px] px-2 rounded-[4px] text-[12px] sm:text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 whitespace-nowrap ${
                section === 'guide'
                  ? 'bg-[#E50914] text-white'
                  : 'bg-[#262626] text-[#B3B3B3] hover:text-white'
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span className="truncate">OS 모드 · 재생 안내</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 safe-bottom-sheet bg-[#181818]">
          {section === 'queue' && activePlan ? (
            <>
              <div className="bg-[#222222] rounded-lg p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-white min-w-0">
                    Level {activePlan.level ?? '-'} · {activePlan.strategyLabel}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[#E50914]/20 text-[#FF6B6B] tabular-nums shrink-0">
                    {activePlan.totalVideos}편
                  </span>
                </div>
                <p className="text-[12px] text-[#B3B3B3] leading-relaxed">{activePlan.noteKo}</p>

                {activePlan.level === 1 && activePlan.primaryUrl && (
                  <a
                    href={activePlan.primaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="modal-primary-pl-link"
                    className="mt-1 w-full min-h-[42px] px-4 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[13px] font-extrabold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>공식 재생목록 바로 열기</span>
                    <ExternalLink className="w-4 h-4 opacity-75" />
                  </a>
                )}
              </div>

              {activePlan.batches.length > 0 && (
                <section aria-label="배치 큐 목록" className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[14px] font-bold text-white">
                      배치 재생 큐 ({activePlan.batches.length}개 묶음)
                    </h3>
                    <span className="text-[11px] text-[#808080]">50편 단위 자동 분할</span>
                  </div>

                  {activePlan.batches.map((batch) => {
                    const isChecked = Boolean(checkedBatches[batch.batchIndex]);
                    return (
                      <div
                        key={batch.batchIndex}
                        data-testid={`queue-batch-card-${batch.batchIndex}`}
                        className={`rounded-lg p-3.5 transition-colors ${
                          isChecked ? 'bg-[#46D369]/12' : 'bg-[#222222]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-white truncate tabular-nums">
                              {batch.label}
                            </p>
                            <p className="text-[11px] text-[#B3B3B3] tabular-nums">
                              포함 회차 {batch.episodeIds.length}개 · 영상 {batch.videoIds.length}편
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleBatchChecked(batch.batchIndex)}
                            data-testid={`batch-check-btn-${batch.batchIndex}`}
                            aria-pressed={isChecked}
                            className={`min-h-[38px] px-3 rounded-[4px] text-[12px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-[#46D369]/20 text-[#46D369]'
                                : 'bg-[#2E2E2E] text-[#B3B3B3] hover:text-white'
                            }`}
                          >
                            {isChecked ? (
                              <CheckCircle2 className="w-4 h-4 text-[#46D369]" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                            <span>{isChecked ? '실행됨' : '체크'}</span>
                          </button>
                        </div>

                        <a
                          href={batch.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`batch-launch-link-${batch.batchIndex}`}
                          className="w-full min-h-[42px] px-3 rounded-[4px] bg-white hover:bg-white/90 text-[#141414] text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>이 배치 YouTube로 열기</span>
                          <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                        </a>
                      </div>
                    );
                  })}
                </section>
              )}

              {activePlan.exportBundle.videoIds.length > 0 && (
                <section className="bg-[#222222] rounded-lg p-4 space-y-3">
                  <div>
                    <h3 className="text-[13px] font-bold text-white">
                      원클릭 ID · URL 목록 내보내기
                    </h3>
                    <p className="text-[11px] text-[#808080] mt-0.5">
                      개인 YouTube 재생목록에 붙여넣거나 iOS에서 개별 확인용으로 복사할 수 있습니다.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('ids_nl', activePlan.exportBundle.idsNewline)}
                      data-testid="copy-video-ids-btn"
                      className="min-h-[42px] min-w-0 px-2.5 sm:px-3 rounded-[4px] bg-[#2E2E2E] hover:bg-[#3A3A3A] text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedKey === 'ids_nl' ? (
                        <Check className="w-4 h-4 text-[#46D369] shrink-0" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#F5C518] shrink-0" />
                      )}
                      <span className="truncate">{copiedKey === 'ids_nl' ? '복사됨' : 'Video ID 복사'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy('urls_nl', activePlan.exportBundle.urlsNewline)}
                      data-testid="copy-urls-btn"
                      className="min-h-[42px] min-w-0 px-2.5 sm:px-3 rounded-[4px] bg-[#2E2E2E] hover:bg-[#3A3A3A] text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedKey === 'urls_nl' ? (
                        <Check className="w-4 h-4 text-[#46D369] shrink-0" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#F5C518] shrink-0" />
                      )}
                      <span className="truncate">{copiedKey === 'urls_nl' ? '복사됨' : 'URL 목록 복사'}</span>
                    </button>
                  </div>

                  {activePlan.exportBundle.watchVideosUrls.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'watch_urls',
                          activePlan.exportBundle.watchVideosUrls.join('\n')
                        )
                      }
                      data-testid="copy-watch-videos-urls-btn"
                      className="w-full min-h-[42px] px-3 rounded-[4px] bg-[#2E2E2E] hover:bg-[#3A3A3A] text-[12px] font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedKey === 'watch_urls' ? (
                        <Check className="w-4 h-4 text-[#46D369]" />
                      ) : (
                        <Copy className="w-4 h-4 text-[#F5C518]" />
                      )}
                      <span>
                        {copiedKey === 'watch_urls'
                          ? '큐 URL 복사됨'
                          : `watch_videos 큐 링크 복사 (${activePlan.exportBundle.watchVideosUrls.length}개)`}
                      </span>
                    </button>
                  )}
                </section>
              )}
            </>
          ) : (
            <>
              <section className="bg-[#222222] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-bold text-white">
                    모바일 YouTube 실행 방식 (URL 모드)
                  </h3>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[#E50914]/20 text-[#FF6B6B]">
                    {urlMode === 'android_intent' ? 'Android Intent' : '표준 HTTPS'}
                  </span>
                </div>
                <p className="text-[12px] text-[#B3B3B3] leading-relaxed">
                  iPhone(Safari)과 일반 환경에서는 <strong className="text-white">표준 HTTPS</strong>
                  가 안전합니다. Android Chrome에서 개별 영상(<code className="text-[#F5C518]">watch?v=...</code>
                  )과 재생목록(<code className="text-[#F5C518]">playlist?list=...</code>)을 앱으로 직접
                  띄울 때 <strong className="text-white">Android Intent</strong>로 전환하세요.{' '}
                  <code className="text-[#F5C518]">/watch_videos</code> 연속 큐는 HTTP 303 리다이렉트(
                  <code className="text-[#F5C518]">TLGG...</code>)가 필요해 Android Intent 모드에서도
                  표준 HTTPS로 안전하게 유지됩니다.
                </p>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUrlModeChange('https')}
                    data-testid="url-mode-https-btn"
                    aria-pressed={urlMode === 'https'}
                    className={`min-h-[42px] min-w-0 px-3 rounded-[4px] text-[12px] font-bold transition-colors cursor-pointer ${
                      urlMode === 'https'
                        ? 'bg-[#E50914] text-white'
                        : 'bg-[#2E2E2E] text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    표준 HTTPS (iOS·기본)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUrlModeChange('android_intent')}
                    data-testid="url-mode-intent-btn"
                    aria-pressed={urlMode === 'android_intent'}
                    className={`min-h-[42px] min-w-0 px-3 rounded-[4px] text-[12px] font-bold transition-colors cursor-pointer ${
                      urlMode === 'android_intent'
                        ? 'bg-[#E50914] text-white'
                        : 'bg-[#2E2E2E] text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    Android Intent 강제
                  </button>
                </div>
              </section>

              <section className="bg-[#222222] rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-[#E50914]" />
                  <h3 className="text-[14px] font-bold text-white">
                    3단계 공식 YouTube 연결 구조
                  </h3>
                </div>

                <div className="space-y-2.5 text-[12px] leading-relaxed">
                  <div className="p-3 rounded-md bg-[#181818]">
                    <p className="font-bold text-[#60A5FA]">
                      Level 1 · 공식 재생목록 (PL...) 우선 연결
                    </p>
                    <p className="text-[#B3B3B3] mt-1">
                      MBC·KBS·tvN·디글·채널십오야·SBS 공식 채널의 단일 회차 목록(
                      <code className="text-white">episode_playlist_id</code>)이나 전용 특집 목록(
                      <code className="text-white">special_playlist_id</code>)이 있으면 모바일
                      YouTube 앱 네이티브 큐로 바로 이어집니다.
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-[#181818]">
                    <p className="font-bold text-white">
                      Level 2 · watch_videos 동적 큐 &amp; 50편 분할
                    </p>
                    <p className="text-[#B3B3B3] mt-1">
                      전용 재생목록이 없는 회차나 연속 정주행 묶음은 로그인 없이{' '}
                      <code className="text-white">watch_videos</code>(HTTP 303 → 임시 큐{' '}
                      <code className="text-white">TLGG...</code>)로 최대 50편씩 묶어 엽니다. 50편이
                      넘으면 배치 큐 시트로 자동 분할됩니다.
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-[#181818]">
                    <p className="font-bold text-[#46D369]">
                      Level 3 · iOS Safari 안전망 (개별 파트 런처)
                    </p>
                    <p className="text-[#B3B3B3] mt-1">
                      iOS Universal Links가 <code className="text-white">watch_videos</code>{' '}
                      리다이렉트를 가로채면 첫 편만 열릴 수 있습니다. 이 경우 에피소드 상세 창의{' '}
                      <strong className="text-white">1편·2편 개별 재생 버튼</strong>을 순서대로
                      사용하세요.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
