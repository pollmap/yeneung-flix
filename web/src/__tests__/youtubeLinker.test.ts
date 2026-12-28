import { describe, expect, it } from 'vitest';
import {
  BANNED_BULK_PLAYLIST_IDS,
  PLAYABLE_STATUSES,
  applyYouTubeUrlMode,
  buildEpisodeLinkPlan,
  buildEpisodeQueuePlan,
  buildHubUnitPlan,
  buildSpecialLinkPlan,
  isPlayableStatus,
} from '../lib/youtubeLinker';
import type { AvailabilityStatus, CanonicalTier, Episode, Special } from '../types/archive';
import { buildMockShowDataset } from './testDataset';

function cloneEpisodeWithStatus(
  base: Episode,
  status: AvailabilityStatus,
  tier: CanonicalTier,
  opts: {
    partCount?: number;
    episodePlaylistId?: string | null;
  } = {}
): Episode {
  const count = opts.partCount ?? 1;
  const parts =
    status === 'unavailable_on_youtube'
      ? []
      : Array.from({ length: count }, (_, idx) => ({
          video_id: `vid_${status.slice(0, 4)}_${idx + 1}`.padEnd(11, '0').slice(0, 11),
          part_index: idx + 1,
          title: `파트 ${idx + 1}`,
          channel_id: 'UCWYzc_p0GgfCepIWDHGFmEg',
          channel_name: '디글 :Diggle',
          duration_sec: 1800,
          tier,
          match_confidence: 0.99,
          match_reason: 'test',
          thumbnail_url: 'https://i.ytimg.com/vi/abc123def45/maxresdefault.jpg',
          hq_thumbnail_url: 'https://i.ytimg.com/vi/abc123def45/sddefault.jpg',
        }));

  return {
    ...base,
    youtube: {
      availability_status: status,
      canonical_tier: tier,
      episode_playlist_id: opts.episodePlaylistId ?? null,
      special_playlist_id: null,
      parts,
      dedup_removed_count: 0,
    },
  };
}

describe('youtubeLinker (5 PLAYABLE_STATUSES + Level 1/2/3 + android_intent guard)', () => {
  const baseDataset = buildMockShowDataset('earth_arcade');
  const baseEp = baseDataset.episodes[0];

  it('recognizes all 5 PLAYABLE_STATUSES including official_highlight and partial_available', () => {
    const expectedPlayable: AvailabilityStatus[] = [
      'full_available',
      'segmented_only',
      'official_compilation',
      'official_highlight',
      'partial_available',
    ];
    for (const status of expectedPlayable) {
      expect(PLAYABLE_STATUSES.has(status)).toBe(true);
      expect(isPlayableStatus(status)).toBe(true);
    }
    expect(isPlayableStatus('unavailable_on_youtube')).toBe(false);
  });

  it('returns exact strategyLabel and noteKo for official_highlight and partial_available', () => {
    const highlightEp = cloneEpisodeWithStatus(
      baseEp,
      'official_highlight',
      'official_episode_highlight'
    );
    const highlightPlan = buildEpisodeLinkPlan(highlightEp);
    expect(highlightPlan.isAvailable).toBe(true);
    expect(highlightPlan.level).toBe(3);
    expect(highlightPlan.strategyLabel).toBe('공식 요약 바로 재생');
    expect(highlightPlan.noteKo).toBe(
      '공식 YouTube 채널의 회차 요약 영상으로 모바일 YouTube 앱에서 즉시 재생됩니다.'
    );
    expect(highlightPlan.primaryUrl).toContain('https://www.youtube.com/watch?v=');

    const partialEp = cloneEpisodeWithStatus(
      baseEp,
      'partial_available',
      'original_full_part',
      { partCount: 2 }
    );
    const partialPlan = buildEpisodeLinkPlan(partialEp);
    expect(partialPlan.isAvailable).toBe(true);
    expect(partialPlan.level).toBe(2);
    expect(partialPlan.strategyLabel).toBe('부분 업로드 영상 재생');
    expect(partialPlan.noteKo).toBe(
      '공식 YouTube 채널에 확인된 검증 파트를 순서대로 재생합니다.'
    );
    expect(partialPlan.primaryUrl).toContain('https://www.youtube.com/watch_videos?video_ids=');

    const unavailEp = cloneEpisodeWithStatus(baseEp, 'unavailable_on_youtube', 'unavailable');
    const unavailPlan = buildEpisodeLinkPlan(unavailEp);
    expect(unavailPlan.isAvailable).toBe(false);
    expect(unavailPlan.level).toBeNull();
    expect(unavailPlan.primaryUrl).toBeNull();
  });

  it('supports Level 1 playlist, Level 2 50-video batches, and blocks banned bulk playlists', () => {
    const plEp = cloneEpisodeWithStatus(baseEp, 'segmented_only', 'original_segmented_playlist', {
      partCount: 3,
      episodePlaylistId: 'PL_VALID_SINGLE_EP_001',
    });
    const l1Plan = buildEpisodeLinkPlan(plEp);
    expect(l1Plan.level).toBe(1);
    expect(l1Plan.playlistId).toBe('PL_VALID_SINGLE_EP_001');
    expect(l1Plan.primaryUrl).toBe('https://www.youtube.com/playlist?list=PL_VALID_SINGLE_EP_001');

    const bannedId = Array.from(BANNED_BULK_PLAYLIST_IDS)[0];
    const bannedPlEp = cloneEpisodeWithStatus(baseEp, 'segmented_only', 'original_segmented_playlist', {
      partCount: 2,
      episodePlaylistId: bannedId,
    });
    const fallbackL2Plan = buildEpisodeLinkPlan(bannedPlEp);
    expect(fallbackL2Plan.level).toBe(2);
    expect(fallbackL2Plan.playlistId).toBeNull();

    // 55 episodes -> 2 queue batches (50 + 5)
    const manyEps = Array.from({ length: 55 }, (_, i) =>
      cloneEpisodeWithStatus(
        { ...baseEp, episode_id: `ea-s01-e${i + 1}`, global_number: i + 1 },
        'full_available',
        'original_single_full'
      )
    ).map((ep, i) => ({
      ...ep,
      youtube: {
        ...ep.youtube,
        parts: ep.youtube.parts.map((p) => ({
          ...p,
          video_id: `batchvid${String(i + 1).padStart(3, '0')}`,
        })),
      },
    }));
    const queuePlan = buildEpisodeQueuePlan(manyEps);
    expect(queuePlan.level).toBe(2);
    expect(queuePlan.batches).toHaveLength(2);
    expect(queuePlan.batches[0].videoIds).toHaveLength(50);
    expect(queuePlan.batches[1].videoIds).toHaveLength(5);
  });

  it('keeps /watch_videos strictly HTTPS even in android_intent mode while converting /watch and /playlist', () => {
    const watchHttps = 'https://www.youtube.com/watch?v=abc123def45';
    const playlistHttps = 'https://www.youtube.com/playlist?list=PL1234567890';
    const watchVideosHttps = 'https://www.youtube.com/watch_videos?video_ids=vid1,vid2';

    expect(applyYouTubeUrlMode(watchHttps, 'android_intent')).toBe(
      'intent://www.youtube.com/watch?v=abc123def45#Intent;package=com.google.android.youtube;scheme=https;end'
    );
    expect(applyYouTubeUrlMode(playlistHttps, 'android_intent')).toBe(
      'intent://www.youtube.com/playlist?list=PL1234567890#Intent;package=com.google.android.youtube;scheme=https;end'
    );
    expect(applyYouTubeUrlMode(watchVideosHttps, 'android_intent')).toBe(watchVideosHttps);

    // Multi-part episode in android_intent mode must keep primaryUrl as HTTPS /watch_videos
    const multiPartEp = cloneEpisodeWithStatus(baseEp, 'segmented_only', 'original_segmented_playlist', {
      partCount: 2,
    });
    const plan = buildEpisodeLinkPlan(multiPartEp, { urlMode: 'android_intent' });
    expect(plan.primaryUrl).toMatch(/^https:\/\/www\.youtube\.com\/watch_videos\?video_ids=/);
    expect(plan.primaryUrl).not.toContain('intent://');
    expect(plan.partLinks[0].url).toMatch(/^intent:\/\//);
  });

  it('handles reverse-order special playlists and official_highlight entry episode in buildSpecialLinkPlan', () => {
    const ep1 = cloneEpisodeWithStatus(
      { ...baseEp, episode_id: 'nj-s01-e01', global_number: 1 },
      'official_highlight',
      'official_episode_highlight'
    );
    const ep2 = {
      ...cloneEpisodeWithStatus(
        { ...baseEp, episode_id: 'nj-s01-e02', global_number: 2 },
        'official_highlight',
        'official_episode_highlight'
      ),
      youtube: {
        ...cloneEpisodeWithStatus(baseEp, 'official_highlight', 'official_episode_highlight').youtube,
        parts: [
          {
            ...baseEp.youtube.parts[0],
            video_id: 'hl_vid_0002',
            special_playlist_index: 2,
            tier: 'official_episode_highlight' as const,
          },
        ],
      },
    };
    const special: Special = {
      ...baseDataset.specials[0],
      special_id: 'nj-sp-rev',
      episode_ids: ['nj-s01-e01', 'nj-s01-e02'],
      entry_episode_id: 'nj-s01-e01',
      episode_count: 2,
      playlist_id: 'PL_REVERSE_SPECIAL_01',
      availability_status: 'official_highlight',
    };

    // Reverse order forces chronological Level 2 queue
    const revPlan = buildSpecialLinkPlan(special, [ep2, ep1], { isReverseOrder: true });
    expect(revPlan.level).toBe(2);
    expect(revPlan.playlistId).toBeNull();
    expect(revPlan.exportBundle.videoIds).toEqual([
      ep1.youtube.parts[0].video_id,
      'hl_vid_0002',
    ]);

    // When Ep1 is playable (even official_highlight) without special_playlist_index while Ep2 has one,
    // buildSpecialLinkPlan refuses to skip Ep1 and falls back to chronological Level 2 queue
    const nonSkipPlan = buildSpecialLinkPlan(special, [ep1, ep2], { isReverseOrder: false });
    expect(nonSkipPlan.level).toBe(2);
    expect(nonSkipPlan.exportBundle.videoIds[0]).toBe(ep1.youtube.parts[0].video_id);
  });

  it('computes unified hub play plans via buildHubUnitPlan across playlist, single, multi-video, and unavailable cases', () => {
    const plPlan = buildHubUnitPlan('대탈출 아크', ['v1', 'v2'], 'PL_HUB_01', 'full_available', 'android_intent');
    expect(plPlan?.level).toBe(1);
    expect(plPlan?.primaryUrl).toContain('intent://www.youtube.com/playlist?list=PL_HUB_01');

    const singlePlan = buildHubUnitPlan('단편', ['vidSingle01'], null, 'official_highlight', 'https');
    expect(singlePlan?.level).toBe(3);
    expect(singlePlan?.primaryUrl).toBe('https://www.youtube.com/watch?v=vidSingle01');

    const multiPlan = buildHubUnitPlan('모음', ['vid1', 'vid2'], null, 'segmented_only', 'android_intent');
    expect(multiPlan?.level).toBe(2);
    expect(multiPlan?.primaryUrl).toBe('https://www.youtube.com/watch_videos?video_ids=vid1,vid2');

    expect(buildHubUnitPlan('미등록', ['v1'], null, 'unavailable_on_youtube', 'https')).toBeUndefined();
    expect(buildHubUnitPlan('빈영상', [], null, 'full_available', 'https')).toBeUndefined();
  });
});
