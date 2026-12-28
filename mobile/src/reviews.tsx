import { MotionPress as Pressable } from './motion';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { api, segment, type Category, type Review, type ReviewDigest, type ReviewSummary } from './api';
import { ReviewHighlights, ReviewOverview } from './product-review-insights';
import { ReviewCard } from './review-card';
import type { Shop } from './offers';
import { ReviewFilters } from './review-filters';
import {
  filterReviews, reviewPage, reviewStats, type Filters,
} from './review-model';
import { useBuyerAction } from './session';
import { Button, colors, Empty, Loading, Notice, styles } from './ui';

const empty: Review[] = [];
interface ReviewsResponse {
  items: Review[];
  total: number;
  productSummary: ReviewSummary;
  aiDigestStatus?: string;
}

export function Reviews({ productId, category, shop, initial, onPageChange }: {
  productId: string; category: Category; shop?: Shop; initial?: ReviewSummary; onPageChange: (offset: number) => void;
}) {
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(1);
  const [votes, setVotes] = useState<Record<string, boolean>>({});
  const filterOffset = useRef(0);
  const resultsOffset = useRef(0);
  const client = useQueryClient();
  const { accountId, requireToken } = useBuyerAction();
  const path = '/catalog/products/' + segment(productId) + '/reviews';
  const data = useQuery({
    queryKey: ['reviews', productId, 'all', 'newest'],
    queryFn: ({ signal }) => api<ReviewsResponse>(path + '?filter=all&sort=newest', { signal }),
  });
  const summary = data.data?.productSummary ?? initial;
  const reviews = data.data?.items ?? empty;
  const refresh = !!reviews.length && data.data?.aiDigestStatus !== 'fresh';
  const digest = useQuery({
    queryKey: ['review-digest', productId, summary?.reviewCount, summary?.updatedAt],
    enabled: refresh,
    queryFn: ({ signal }) => api<{ aiDigest?: ReviewDigest | null }>(path + '/ai-digest', { signal }),
    staleTime: 5 * 60 * 1000, retry: false,
  });
  const helpful = useMutation({
    mutationFn: ({ id, token }: { id: string; token: string; voter?: string }) =>
      api<{ reviewId: string; viewerHasVoted: boolean }>('/reviews/' + segment(id) + '/helpful', { token, method: 'POST' }),
    onSuccess: (vote, request) => {
      setVotes(previous => ({ ...previous, [request.voter + ':' + vote.reviewId]: vote.viewerHasVoted }));
      return client.invalidateQueries({ queryKey: ['reviews', productId] });
    },
  });
  const stats = useMemo(() => reviewStats(reviews), [reviews]);
  const matched = useMemo(() => filterReviews(reviews, filters), [reviews, filters]);
  const { pages, current, shown, from, to } = reviewPage(matched, page);

  const update = useCallback((next: Filters) => {
    setFilters(next);
    setPage(1);
  }, []);
  const inspect = useCallback((next: Filters) => {
    Keyboard.dismiss();
    update(next);
    requestAnimationFrame(() => onPageChange(filterOffset.current));
  }, [onPageChange, update]);
  const select = useCallback((aspect: string) => inspect({ aspect }), [inspect]);
  const { mutate } = helpful;
  const vote = useCallback((id: string) => {
    const token = requireToken('/products/' + segment(productId));
    if (token) mutate({ id, token, voter: accountId });
  }, [accountId, mutate, productId, requireToken]);
  function changePage(next: number) {
    Keyboard.dismiss();
    setPage(next);
    requestAnimationFrame(() => onPageChange(resultsOffset.current));
  }
  const reset = () => inspect({});
  const count = data.data?.total ?? summary?.reviewCount;
  return <View style={s.section}>
    <View style={s.row}>
      <Text accessibilityRole="header" style={[s.heading, styles.flex]}>Đánh giá sản phẩm</Text>
      {count != null && <Text style={s.badge}>{count} nhận xét</Text>}
    </View>
    <Notice error={data.error} retry={data.isError ? () => void data.refetch() : undefined} />
    {data.isPending && <Loading />}
    {data.isSuccess && reviews.length === 0 && <Empty title="Chưa có đánh giá" icon="star-outline" />}
    {!!reviews.length && <>
      {summary && <>
        <ReviewOverview goBack={() => onPageChange(0)} category={category} summary={summary} stats={stats} activeStar={filters.star} inspect={inspect} />
        <ReviewHighlights productId={productId} summary={summary} reviews={reviews} digest={(refresh && digest.data?.aiDigest) || summary.aiDigest}
          fetching={refresh && digest.isFetching} failed={refresh && digest.isError} retry={() => void digest.refetch()}
          inspect={inspect} active={filters.point} />
      </>}
      <View onLayout={e => { filterOffset.current = e.nativeEvent.layout.y; }}>
        <ReviewFilters stats={stats} filters={filters} update={update} reset={reset} />
      </View>
      <View onLayout={e => { resultsOffset.current = e.nativeEvent.layout.y; }} style={s.results}>
        <Text style={s.range} accessibilityLiveRegion="polite">
          {matched.length ? from + '–' + to + ' trong ' + matched.length + ' đánh giá' : '0 đánh giá'}
        </Text>
        {pages > 1 && <View style={s.compactPager}>
          <Pressable accessibilityRole="button" accessibilityLabel="Trang đánh giá trước" disabled={current === 1}
            style={({ pressed }) => [s.arrow, current === 1 && s.disabled, pressed && styles.pressed]} onPress={() => changePage(current - 1)}>
            <Ionicons name="chevron-back" size={17} color={colors.blueDark} />
          </Pressable>
          <Text style={s.rating}>{current}/{pages}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Trang đánh giá sau" disabled={current === pages}
            style={({ pressed }) => [s.arrow, current === pages && s.disabled, pressed && styles.pressed]} onPress={() => changePage(current + 1)}>
            <Ionicons name="chevron-forward" size={17} color={colors.blueDark} />
          </Pressable>
        </View>}
      </View>
      {!shown.length && <Empty title="Không có đánh giá phù hợp" icon="search-outline" action={<Button title="Xóa bộ lọc" tone="quiet" onPress={reset} />} />}
      {!!shown.length && <View style={s.cards}>
        {shown.map(review => {
          const targeted = helpful.variables?.id === review.id && helpful.variables.voter === accountId;
          return <ReviewCard key={review.id} review={review} query={filters.query || filters.highlight} shop={shop}
            voted={votes[accountId + ':' + review.id] ?? !!review.viewerHasVoted} vote={vote} select={select}
            busy={targeted && helpful.isPending} disabled={helpful.isPending} error={targeted ? helpful.error : undefined} />;
        })}
      </View>}
      {pages > 1 && <View style={s.pager}>
        {[-1, 0, 1].map(step => {
          if (!step) return <Text key="page" style={s.page}>Trang {current}/{pages}</Text>;
          const prev = step === -1;
          const disabled = prev ? current === 1 : current === pages;
          return <Pressable key={step} accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
            onPress={() => changePage(current + step)} style={({ pressed }) => [s.pageButton, disabled && s.disabled, pressed && styles.pressed]}>
            {prev && <Ionicons name="chevron-back" color={colors.blueDeep} size={17} />}
            <Text style={s.pageLink}>{prev ? 'Trang trước' : 'Trang sau'}</Text>
            {!prev && <Ionicons name="chevron-forward" color={colors.blueDeep} size={17} />}
          </Pressable>;
        })}
      </View>}
    </>}
  </View>;
}

const s = StyleSheet.create({
  section: { backgroundColor: colors.paper, marginTop: 9, padding: 15, gap: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { color: colors.navy, fontSize: 19, fontWeight: '700', letterSpacing: -.35 },
  badge: { backgroundColor: '#EFF4FC', color: '#405979', fontSize: 12, fontWeight: '600', paddingVertical: 5, paddingHorizontal: 9, borderRadius: 13, overflow: 'hidden' },
  results: { minHeight: 33, alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row', gap: 6 },
  compactPager: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  arrow: { height: 38, width: 38, alignItems: 'center', justifyContent: 'center' },
  range: { color: '#52617C', fontWeight: '500', fontSize: 13, flexShrink: 1 },
  cards: { backgroundColor: '#F2F5FB', marginHorizontal: -15, paddingHorizontal: 11, paddingVertical: 12, gap: 11, marginTop: -6 },
  rating: { fontSize: 13, color: '#233552', fontWeight: '600' },
  pager: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingVertical: 6 },
  pageButton: { flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 3, minHeight: 46, backgroundColor: colors.mist, borderRadius: 13 },
  pageLink: { color: colors.blueDeep, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  page: { color: '#2B4064', fontSize: 13, fontWeight: '600' },
  disabled: { opacity: .38 },
});
