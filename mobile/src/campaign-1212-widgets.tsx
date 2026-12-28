import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { memo, useId, useRef, useState, type ReactNode } from 'react';
import Animated, { interpolate, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { MotionPress as Pressable, easeMove, useChangePhase, useMotionLoop, useReducedMotion } from './motion';
import {
  FlatList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { coverPhoto, productPrice, vnd, webAsset, type DealVoucher, type Product } from './api';
import { GradientFill } from './gradient';
import { colors } from './ui';

export function SpringPressable({
  onPress,
  disabled,
  style,
  children,
  scaleTo = 0.965,
  accessibilityLabel,
  accessibilityRole = 'button',
  haptic = false,
}: {
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  scaleTo?: number;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
  haptic?: boolean;
}) {
  return (
    <Pressable depth={scaleTo}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={() => {
        if (haptic) void Haptics.selectionAsync();
        onPress?.();
      }}
    >
      <View style={style}>{children}</View>
    </Pressable>
  );
}

function ShimmerSheen({ width = 280, delay = 0 }: { width?: number; delay?: number }) {
  const reduced = useReducedMotion();
  const period = 1350 + delay + 2400;
  const progress = useMotionLoop(period);
  const shine = useAnimatedStyle(() => {
    const x = interpolate(progress.get() * period, [delay, delay + 1350], [-90, width + 90], 'clamp');
    return { transform: [{ translateX: x }, { skewX: '-22deg' }] };
  });
  if (reduced) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        w.shimmerBar,
        shine,
      ]}
    />
  );
}

/**
 * Sculpted SVG Primary Ribbon ("HOT NHẤT HÔM NAY", "KHUYẾN MÃI LÊN TỚI 90%", "SIÊU RẺ CHỈ TỪ 99K").
 * Features beveled royal-blue-to-cobalt gradient, gold edge trim, sweeping light sheen,
 * and crisp bespoke SVG gift-ribbon bow + 3D metallic MIXI gold coin on the right cap.
 */
export const PrimaryRibbon = memo(function PrimaryRibbon({
  title,
  highlight,
  note,
}: {
  title: string;
  highlight?: string;
  note?: string;
}) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <View style={w.ribbonBlock}>
      <View style={w.primaryRibbonRow}>
        <View style={w.primaryRibbonBar}>
          <GradientFill
            horizontal
            colors={[
              { offset: '0%', color: '#0B1E59' },
              { offset: '48%', color: '#1D4ED8' },
              { offset: '86%', color: '#2563EB' },
              { offset: '100%', color: '#3B82F6' },
            ]}
          />
          <View style={w.ribbonSpecularTop} />
          <View style={w.ribbonBottomGold} />
          <ShimmerSheen width={280} delay={500} />
          <Text numberOfLines={1} style={w.primaryRibbonText}>
            {title}
            {!!highlight && <Text style={w.primaryRibbonHighlight}>{' ' + highlight}</Text>}
          </Text>
        </View>

        {/* Bespoke SVG Sculpted Gift Bow + 3D Gold Coin Cap */}
        <View style={w.ribbonSvgCap} pointerEvents="none">
          <Svg width={52} height={46} viewBox="0 0 52 46">
            <Defs>
              <LinearGradient id={`bow_${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FDE047" />
                <Stop offset="55%" stopColor="#F59E0B" />
                <Stop offset="100%" stopColor="#D97706" />
              </LinearGradient>
              <LinearGradient id={`coin_${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#FEF08A" />
                <Stop offset="50%" stopColor="#FACC15" />
                <Stop offset="100%" stopColor="#B45309" />
              </LinearGradient>
            </Defs>
            {/* Festive angled satin ribbon */}
            <Path
              d="M11 4 L22 2 L35 28 L25 32 Z"
              fill={`url(#bow_${gid})`}
              stroke="#FEF9C3"
              strokeWidth={1}
            />
            {/* Bow loop */}
            <Path
              d="M18 10 C22 2, 34 3, 30 13 C27 17, 20 16, 18 10 Z"
              fill="#F59E0B"
              stroke="#FEF08A"
              strokeWidth={0.9}
            />
            {/* Small confetti sparks */}
            <Polygon points="40,7 42,11 46,12 42,14 40,18 38,14 34,12 38,11" fill="#FDE047" />
            <Circle cx="8" cy="10" r="2.2" fill="#38BDF8" />
            <Circle cx="44" cy="27" r="2" fill="#FB7185" />
            {/* 3D Beveled Gold Coin */}
            <Circle cx="24" cy="31" r="12" fill={`url(#coin_${gid})`} stroke="#FEF9C3" strokeWidth={1.6} />
            <Circle cx="24" cy="31" r="8.8" fill="none" stroke="#B45309" strokeWidth={1} strokeOpacity={0.55} />
            <Path
              d="M19.5 35 L19.5 27 L24 31.8 L28.5 27 L28.5 35"
              fill="none"
              stroke="#78350F"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </View>
      {!!note && <Text style={w.ribbonNote}>{note}</Text>}
    </View>
  );
});

/**
 * True Bezier SVG Folded Secondary Ribbon ("GIÁNG SINH LUNG LINH", "DEAL HOT HÔM NAY", "FLASH SALE CHỚP NHOÁNG").
 * Smooth curved ribbon edge + seamless folded top-right ear — zero boxy joints!
 */
export const FoldedBlueRibbon = memo(function FoldedBlueRibbon({
  title,
  highlight,
}: {
  title: string;
  highlight?: string;
}) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <View style={w.foldedOuter}>
      <View style={w.foldedContainer}>
        <Svg
          width="100%"
          height={36}
          viewBox="0 0 280 36"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id={`fb_${gid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#0A1E5E" />
              <Stop offset="62%" stopColor="#1D4ED8" />
              <Stop offset="100%" stopColor="#2563EB" />
            </LinearGradient>
          </Defs>
          {/* Seamless dark navy top-right folded curl */}
          <Path d="M262 2 C272 2, 279 7, 279 14 L268 14 Z" fill="#061238" />
          {/* Smooth curved main ribbon body */}
          <Path
            d="M0 4 L264 4 C272 4, 274 10, 271 21 C268 30, 261 34, 250 34 L0 34 Z"
            fill={`url(#fb_${gid})`}
          />
          {/* Subtle glass top specular line */}
          <Path d="M0 5.5 L260 5.5" stroke="#93C5FD" strokeOpacity={0.45} strokeWidth={1.2} />
        </Svg>

        <View style={w.foldedInnerRow}>
          <Ionicons name="sparkles" size={12} color="#FDE047" />
          <Text numberOfLines={1} style={w.foldedRibbonText}>
            {title}
            {!!highlight && <Text style={w.foldedRibbonHighlight}>{' ' + highlight}</Text>}
          </Text>
        </View>
      </View>
    </View>
  );
});

function formatVoucherHeadline(v: DealVoucher, compact = false) {
  if (v.discountType === 'PERCENT') {
    const maxK = v.maxDiscount ? Math.round(v.maxDiscount / 1000) : null;
    const maxStr = maxK ? (maxK >= 1000 ? `${maxK / 1000}trđ` : `${maxK}kđ`) : null;
    return {
      main: `Giảm ${v.discountValue}%`,
      sub: maxStr ? (compact ? `Tối đa ${maxStr}` : `Giảm tối đa ${maxStr}`) : 'Áp dụng toàn đơn',
    };
  }
  const valK = Math.round(v.discountValue / 1000);
  return {
    main: `Giảm ${valK >= 1000 ? `${valK / 1000}trđ` : `${valK}k`}`,
    sub: compact ? 'Trừ thẳng đơn' : 'Trừ trực tiếp đơn hàng',
  };
}

function formatMinOrder(minOrderValue: number, compact = false) {
  if (!minOrderValue || minOrderValue <= 0) return compact ? 'Đơn từ 0đ' : 'Đơn tối thiểu 0đ';
  const k = Math.round(minOrderValue / 1000);
  const amt = k >= 1000 ? `${k / 1000}trđ` : `${k}kđ`;
  return compact ? `Đơn từ ${amt}` : `Đơn tối thiểu ${amt}`;
}

/**
 * Refined Shopee-exact Scalloped Voucher Ticket with crisp SVG serrated edge,
 * perforated vertical tear line, tactile spring button, and rotated circular "ĐÃ LƯU" seal!
 */
export const ScallopedVoucherTicket = memo(function ScallopedVoucherTicket({
  voucher,
  variant = 'full',
  claimed,
  busy,
  onClaim,
  onInfo,
  stubTone = 'royal',
  tagText,
  multiplier,
}: {
  voucher: DealVoucher;
  variant?: 'full' | 'compact';
  claimed?: boolean;
  busy?: boolean;
  onClaim: () => void;
  onInfo?: () => void;
  stubTone?: 'royal' | 'navy';
  tagText?: string;
  multiplier?: string;
}) {
  const compact = variant === 'compact';
  const { main, sub } = formatVoucherHeadline(voucher, compact);
  const scallops = compact ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6];

  return (
    <View style={[w.ticketWrap, compact && w.ticketWrapCompact]}>
      {/* Left Colorful Stub with Precision Scalloped Left Edge */}
      <View
        style={[
          w.ticketStub,
          compact && w.ticketStubCompact,
          stubTone === 'navy' && w.ticketStubNavy,
        ]}
      >
        <GradientFill
          colors={
            stubTone === 'navy'
              ? ['#091536', '#163585']
              : ['#1339A8', '#2563EB']
          }
        />
        <View style={w.scallopCol} pointerEvents="none">
          {scallops.map((i) => (
            <View key={i} style={w.scallopDot} />
          ))}
        </View>
        <View style={w.vipCrownBadge}>
          <Ionicons name="ribbon" size={compact ? 10 : 12} color="#FDE047" />
          <Text style={[w.vipBadgeText, compact && { fontSize: 9.5 }]}>VIP</Text>
        </View>
        <Text numberOfLines={1} style={[w.stubBrand, compact && { fontSize: 8 }]}>
          {stubTone === 'navy' ? 'MIXI MALL' : 'MIXI'}
        </Text>
      </View>

      {/* Crisp Dashed Perforation Divider (zero Yoga height inflation) */}
      <View style={w.perfLine} pointerEvents="none" />

      {/* Right White Body */}
      <View style={[w.ticketBody, compact && w.ticketBodyCompact]}>
        {!!multiplier && (
          <View style={w.multBadge}>
            <Text style={w.multBadgeText}>{multiplier}</Text>
          </View>
        )}

        <View style={{ flex: 1, gap: compact ? 2 : 3 }}>
          <Text numberOfLines={compact ? 1 : 2} style={[w.ticketMain, compact && w.ticketMainCompact]}>
            {compact ? main : `${main} · ${sub}`}
          </Text>
          {compact && (
            <Text numberOfLines={1} style={w.ticketSubCompact}>
              {sub}
            </Text>
          )}
          <Text numberOfLines={1} style={[w.ticketMin, compact && w.ticketMinCompact]}>
            {formatMinOrder(voucher.minOrderValue, compact)}
          </Text>
          {!!tagText && (
            <View style={w.ticketTagBox}>
              <Text numberOfLines={1} style={w.ticketTagText}>{tagText}</Text>
            </View>
          )}

          {!compact && (
            <View style={w.ticketMetaRow}>
              <Text style={w.ticketMetaMuted}>Mã: {voucher.code}</Text>
              {onInfo && (
                <Pressable onPress={onInfo} hitSlop={6}>
                  <Text style={w.ticketCondLink}>Điều kiện</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {compact ? (
          <View style={{ gap: 4, marginTop: 6 }}>
            <SpringPressable
              disabled={busy || claimed}
              onPress={onClaim}
              haptic
              style={[w.ticketCompactBtn, claimed && w.ticketBtnSaved]}
            >
              <Text style={[w.ticketBtnText, claimed && w.ticketBtnTextSaved]}>
                {busy ? '...' : claimed ? 'Đã lưu ✓' : 'Lưu'}
              </Text>
            </SpringPressable>
            {onInfo && (
              <Pressable onPress={onInfo} hitSlop={4} style={{ alignSelf: 'flex-end' }}>
                <Text style={w.ticketCondLink}>Điều kiện</Text>
              </Pressable>
            )}
          </View>
        ) : claimed ? (
          <View style={w.claimedStamp}>
            <Text style={w.claimedStampText}>ĐÃ LƯU</Text>
            <Ionicons name="checkmark" size={11} color={colors.blueDeep} />
          </View>
        ) : (
          <SpringPressable
            disabled={busy}
            onPress={onClaim}
            haptic
            style={w.ticketFullBtn}
          >
            <GradientFill horizontal colors={['#163EB5', '#2563EB']} />
            <Text style={w.ticketBtnText}>{busy ? '...' : 'Lưu'}</Text>
          </SpringPressable>
        )}
      </View>
    </View>
  );
});

/**
 * Memoized product card for the campaign list.
 */
export const EventProductRailCard = memo(function EventProductRailCard({
  product,
  cardWidth,
  variant = 'showcase',
  onPress,
  onQuickCart,
}: {
  product: Product;
  cardWidth: number;
  variant?: 'showcase' | 'mallHot' | 'voucherCart';
  onPress: () => void;
  onQuickCart?: () => void;
}) {
  const photo = coverPhoto(product);
  const price = productPrice(product);
  const discountPct =
    price.original && price.original > price.amount
      ? Math.round((1 - price.amount / price.original) * 100)
      : product.category === 'LIPSTICK' || product.category === 'SKINCARE'
        ? 28
        : 22;
  const rawRating = product.reviewSummary?.avgRating ?? 0;
  const hasRating = rawRating > 0;
  const reviewCount = product.reviewSummary?.reviewCount ?? 0;
  const trustPct = product.reviewSummary?.trustScorePercent ?? 95;
  const isMall =
    /official|chính hãng|store|mall|roche|oréal|maybelline|rom&nd|cocoon|yody|coolmate|polomanor/i.test(
      product.shopName,
    );
  const shopInitial = (product.shopName || 'M').trim().slice(0, 1).toUpperCase();

  if (variant === 'mallHot') {
    return (
      <SpringPressable onPress={onPress} scaleTo={0.96} style={[w.mallHotCard, { width: cardWidth }]}>
        <View style={[w.cardImgBox, { width: cardWidth, height: cardWidth }]}>
          {photo ? (
            <Image
              source={photo}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={160}
            />
          ) : (
            <Ionicons name="bag-handle-outline" size={24} color={colors.muted} />
          )}
          <View style={w.topRightPctPill}>
            <Text style={w.topRightPctText}>-{discountPct}%</Text>
          </View>
        </View>
        <View style={{ paddingTop: 6, gap: 4 }}>
          <Text numberOfLines={2} style={w.cardTitle}>
            <Text style={isMall ? w.mallInline : w.favInline}>
              {isMall ? ' Mall ' : ' Yêu thích '}
            </Text>
            {' ' + product.name}
          </Text>
          <View style={w.giftOutlineTag}>
            <Text numberOfLines={1} style={w.giftOutlineText}>Mua để nhận quà</Text>
          </View>
          <View style={w.priceInlineRow}>
            <Text numberOfLines={1} style={w.cardPrice}>{vnd(price.amount)}</Text>
            <Ionicons name="ticket" size={12} color={colors.blueDeep} />
          </View>
        </View>
      </SpringPressable>
    );
  }

  return (
    <SpringPressable onPress={onPress} scaleTo={0.965} style={[w.showcaseCard, { width: cardWidth }]}>
      <View style={[w.cardImgBox, { width: cardWidth, height: cardWidth }]}>
        {photo ? (
          <Image
            source={photo}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={160}
          />
        ) : (
          <Ionicons name="bag-handle-outline" size={26} color={colors.muted} />
        )}
        {variant === 'voucherCart' && (
          <View style={w.topRightPctPill}>
            <Text style={w.topRightPctText}>-{discountPct}%</Text>
          </View>
        )}
        <View style={w.imgBottomStrip}>
          <View style={w.strip1212}>
            <Text style={w.strip1212Text}>12·12</Text>
          </View>
          <View style={w.stripGold}>
            <Text style={w.stripGoldText}>VOUCHER</Text>
          </View>
          <View style={w.stripNavy}>
            <Text style={w.stripNavyText}>AI {trustPct}%</Text>
          </View>
        </View>
      </View>

      <View style={w.cardBody}>
        <Text numberOfLines={2} style={w.cardTitle}>
          <Text style={isMall ? w.mallInline : w.favInline}>
            {isMall ? ' Mall ' : ' Yêu thích '}
          </Text>
          {' ' + product.name}
        </Text>

        {variant === 'voucherCart' ? (
          <>
            <View style={w.giftOutlineTag}>
              <Text numberOfLines={1} style={w.giftOutlineText}>Mua để nhận quà</Text>
            </View>
            <View style={w.voucherCartFooter}>
              <View style={w.priceInlineRow}>
                <Text numberOfLines={1} style={w.cardPrice}>{vnd(price.amount)}</Text>
                <Ionicons name="ticket-outline" size={12} color={colors.blueDeep} />
              </View>
              <SpringPressable
                accessibilityLabel="Xem và thêm vào giỏ"
                onPress={onQuickCart ?? onPress}
                haptic
                scaleTo={0.88}
                style={w.quickCartCircle}
              >
                <Ionicons name="cart-outline" size={13.5} color={colors.paper} />
              </SpringPressable>
            </View>
          </>
        ) : (
          <>
            <View style={w.priceInlineRow}>
              <Text numberOfLines={1} style={w.cardPrice}>{vnd(price.amount)}</Text>
              <View style={w.pctSoftPill}>
                <Text style={w.pctSoftText}>-{discountPct}%</Text>
              </View>
            </View>

            <View style={w.ratingMetaRow}>
              {hasRating ? (
                <View style={w.starPill}>
                  <Ionicons name="star" size={9.5} color="#F59E0B" />
                  <Text style={w.starPillText}>{rawRating.toFixed(1)}</Text>
                </View>
              ) : (
                <View style={w.verifiedPill}>
                  <Ionicons name="shield-checkmark" size={9.5} color={colors.blueDeep} />
                  <Text style={w.verifiedPillText}>AI {trustPct}%</Text>
                </View>
              )}
              <Text numberOfLines={1} style={w.soldText}>
                {reviewCount > 0 ? `${reviewCount} đánh giá` : 'Chính hãng'}
              </Text>
            </View>

            <View style={w.shopRow}>
              <View style={w.shopAvatar}>
                <Text style={w.shopAvatarText}>{shopInitial}</Text>
              </View>
              <Text numberOfLines={1} style={w.shopNameText}>{product.shopName}</Text>
            </View>

            <View style={w.etaRow}>
              <Ionicons name="car-outline" size={12} color="#0D9488" />
              <Text numberOfLines={1} style={w.etaTeal}>Giao 2h</Text>
              <Text style={w.etaSep}>|</Text>
              <Ionicons name="location-outline" size={10.5} color={colors.muted} />
              <Text numberOfLines={1} style={w.etaLoc}>MIXI Mall</Text>
            </View>
          </>
        )}
      </View>
    </SpringPressable>
  );
});

export interface CollectionTabDef {
  key: string;
  label: string;
  products: Product[];
}

/**
 * Silky-smooth Shopee-exact Tabbed Collection Card:
 * Keep the campaign list still while its active indicator moves.
 */
export const TabbedCollectionCard = memo(function TabbedCollectionCard({
  tabs,
  onSeeAll,
  onSelectProduct,
}: {
  tabs: CollectionTabDef[];
  onSeeAll: () => void;
  onSelectProduct: (id: string) => void;
}) {
  const { width } = useWindowDimensions();
  const [activeIdx, setActiveIdx] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  const reduced = useReducedMotion();
  const railRef = useRef<FlatList<Product>>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, tabs.length - 1));
  const activeTab = tabs[safeIdx] ?? tabs[0];
  const cardWidth = Math.max(134, Math.min(158, Math.round(width * 0.39)));
  const tabW = tabs.length > 0 && barWidth > 0 ? barWidth / tabs.length : 0;

  const position = safeIdx * tabW;
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? position : withTiming(position, { duration: 150, easing: easeMove }) }],
  }));

  function handleSelectTab(idx: number) {
    if (idx === safeIdx) return;
    void Haptics.selectionAsync();
    setActiveIdx(idx);
    railRef.current?.scrollToOffset({ offset: 0, animated: false });
  }

  if (!activeTab) return null;

  return (
    <View style={w.collectionCard}>
      <View style={w.collectionTopRow}>
        <SpringPressable onPress={onSeeAll} scaleTo={0.94} style={w.seeAllBtn}>
          <Text style={w.seeAllText}>Xem tất cả</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.blueDeep} />
        </SpringPressable>
      </View>

      {tabs.length > 1 && (
        <View
          style={w.segTabBar}
          onLayout={({ nativeEvent }) => setBarWidth(nativeEvent.layout.width)}
        >
          {tabW > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                w.segSliderPill,
                {
                  width: tabW - 4,
                }, indicator,
              ]}
            >
              <GradientFill horizontal colors={['#163EB5', '#2563EB']} />
            </Animated.View>
          )}

          {tabs.map((tab, idx) => {
            const active = idx === safeIdx;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => handleSelectTab(idx)}
                style={w.segTabItem}
              >
                <Text numberOfLines={1} style={[w.segTabText, active && w.segTabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View>
        <FlatList
          ref={railRef}
          horizontal
          data={activeTab.products.slice(0, 10)}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={w.railContent}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={3}
          decelerationRate="fast"
          renderItem={({ item }) => (
            <EventProductRailCard
              product={item}
              cardWidth={cardWidth}
              onPress={() => onSelectProduct(item.id)}
            />
          )}
        />
      </View>
    </View>
  );
});

/**
 * Flagship 3D Animated Gift Box Lucky Card (replaces flat 2D square with bespoke layered SVG 3D Gift Box,
 * radial spotlight glow, gently breathing float animation, haptic burst wiggle & sweeping pill shimmer!).
 */
export const GiftBoxLuckyCard = memo(function GiftBoxLuckyCard({
  onGoVouchers,
}: {
  onGoVouchers: () => void;
}) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [opened, setOpened] = useState(false);
  const float = useMotionLoop(1450, !opened, true);
  const open = useChangePhase(opened, 275);
  const gift = useAnimatedStyle(() => ({ transform: [
    { translateY: -5 * float.get() }, { scale: interpolate(open.get(), [0, .63, 1], [.92, 1.12, 1]) },
  ] }));
  const glow = useAnimatedStyle(() => ({ transform: [{ scale: .92 + .1 * float.get() }] }));

  function handleTapGift() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (opened) {
      onGoVouchers();
      return;
    }
    setOpened(true);
  }

  return (
    <View style={w.giftCard}>
      {/* Radiant Spotlight Background SVG */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 360 220" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`spot_${gid}`} cx="50%" cy="48%" rx="58%" ry="60%">
              <Stop offset="0%" stopColor="#3B82F6" stopOpacity={1} />
              <Stop offset="52%" stopColor="#1D4ED8" stopOpacity={1} />
              <Stop offset="100%" stopColor="#091536" stopOpacity={1} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="360" height="220" fill={`url(#spot_${gid})`} />
          {/* Soft celebratory sunburst rays */}
          <Polygon points="180,108 40,0 110,0" fill="#FFFFFF" fillOpacity={0.05} />
          <Polygon points="180,108 250,0 320,0" fill="#FFFFFF" fillOpacity={0.05} />
          <Polygon points="180,108 360,70 360,145" fill="#FDE047" fillOpacity={0.06} />
          <Polygon points="180,108 0,70 0,145" fill="#FDE047" fillOpacity={0.06} />
          {/* Floating bokeh confetti dots */}
          <Circle cx="52" cy="148" r="4" fill="#FDE047" fillOpacity={0.65} />
          <Circle cx="312" cy="136" r="5" fill="#38BDF8" fillOpacity={0.55} />
          <Circle cx="86" cy="72" r="3" fill="#FB7185" fillOpacity={0.7} />
          <Circle cx="282" cy="76" r="3.5" fill="#FDE047" fillOpacity={0.75} />
        </Svg>
      </View>

      <View style={w.giftTopRow}>
        <View style={w.giftIconBubble}>
          <Ionicons name="help" size={14} color="#FFFFFF" />
        </View>
        <View style={w.giftHeaderPill}>
          <Text style={w.giftHeaderTop}>12·12 MỞ HỘP QUÀ MIỄN PHÍ</Text>
          <Text style={w.giftHeaderMain}>SĂN QUÀ & VOUCHER MIXI VIP</Text>
        </View>
        <View style={[w.giftIconBubble, { backgroundColor: '#10B981' }]}>
          <Ionicons name="gift" size={14} color="#FFFFFF" />
        </View>
      </View>

      <Pressable accessibilityRole="button" onPress={handleTapGift} style={w.giftCenter}>
        {/* Breathing Golden Aura Ring behind 3D Gift Box */}
        <View style={w.giftStageWrap}>
          <Animated.View
            pointerEvents="none"
            style={[
              w.giftAuraCircle,
              glow,
            ]}
          />
          <Animated.View style={gift}>
            <Svg width={108} height={98} viewBox="0 0 108 98">
              <Defs>
                <LinearGradient id={`bxL_${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#3B82F6" />
                  <Stop offset="100%" stopColor="#1D4ED8" />
                </LinearGradient>
                <LinearGradient id={`bxR_${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#1E40AF" />
                  <Stop offset="100%" stopColor="#0F172A" />
                </LinearGradient>
                <LinearGradient id={`rb_${gid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#FEF08A" />
                  <Stop offset="50%" stopColor="#FACC15" />
                  <Stop offset="100%" stopColor="#D97706" />
                </LinearGradient>
              </Defs>
              {/* Soft ground cast shadow */}
              <Ellipse cx="54" cy="91" rx="34" ry="5.5" fill="#040B24" fillOpacity={0.48} />
              {/* 3D Box Left Face */}
              <Polygon points="20,42 54,54 54,88 20,76" fill={`url(#bxL_${gid})`} />
              {/* 3D Box Right Face */}
              <Polygon points="88,42 54,54 54,88 88,76" fill={`url(#bxR_${gid})`} />
              {/* Gold Vertical Ribbons on Sides */}
              <Polygon points="33,46.5 41,49.4 41,83.4 33,80.5" fill={`url(#rb_${gid})`} />
              <Polygon points="67,49.4 75,46.5 75,80.5 67,83.4" fill={`url(#rb_${gid})`} />
              {/* Lid (lifts up slightly when opened!) */}
              <G transform={opened ? 'translate(0, -10) rotate(-6 54 34)' : ''}>
                <Polygon points="15,32 54,45 93,32 54,19" fill="#60A5FA" />
                <Polygon points="15,32 54,45 54,54 15,41" fill="#2563EB" />
                <Polygon points="93,32 54,45 54,54 93,41" fill="#1E3A8A" />
                {/* Cross Satin Ribbon on Lid */}
                <Polygon points="30,27 38,24.3 78,37.3 70,40" fill={`url(#rb_${gid})`} />
                <Polygon points="70,24.3 78,27 38,40 30,37.3" fill={`url(#rb_${gid})`} />
                {/* Sculpted Double Ribbon Bow */}
                <Path
                  d="M54 29 C40 12, 24 20, 38 30 C44 33, 50 31, 54 29 Z"
                  fill={`url(#rb_${gid})`}
                  stroke="#FEF9C3"
                  strokeWidth={1}
                />
                <Path
                  d="M54 29 C68 12, 84 20, 70 30 C64 33, 58 31, 54 29 Z"
                  fill={`url(#rb_${gid})`}
                  stroke="#FEF9C3"
                  strokeWidth={1}
                />
                <Circle cx="54" cy="29" r="5" fill="#FDE047" stroke="#FEF9C3" strokeWidth={1.2} />
              </G>
              {/* Sparkling Stars */}
              <Polygon points="14,18 16,22 20,23 16,25 14,29 12,25 8,23 12,22" fill="#FDE047" />
              <Polygon points="94,16 95.5,19 99,20 95.5,21.5 94,25 92.5,21.5 89,20 92.5,19" fill="#FEF08A" />
            </Svg>
          </Animated.View>
        </View>

        {opened ? (
          <View style={w.giftWonBanner}>
            <Text style={w.giftWonTitle}>🎉 Trúng ngay bộ mã DACN1212 & BEAUTY15!</Text>
            <Text style={w.giftWonSub}>Chạm để vào Kho Siêu Voucher lưu ngay →</Text>
          </View>
        ) : (
          <View style={w.giftFreePill}>
            <ShimmerSheen width={210} delay={1200} />
            <Ionicons name="gift" size={14} color={colors.red} />
            <Text style={w.giftFreeText}>Lượt miễn phí · Chạm mở quà</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
});

/**
 * Glossy 3D-lit "MIXI MALL SIÊU RẺ · DEAL ĐỒNG GIÁ 99.000Đ" strip with radial spotlight & shimmer.
 */
export const SuperCheapPromoStrip = memo(function SuperCheapPromoStrip({ onPress }: { onPress: () => void }) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <SpringPressable onPress={onPress} scaleTo={0.98} haptic style={w.cheapStrip}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 360 112" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`ch_${gid}`} cx="72%" cy="50%" rx="65%" ry="85%">
              <Stop offset="0%" stopColor="#3B82F6" />
              <Stop offset="55%" stopColor="#1D4ED8" />
              <Stop offset="100%" stopColor="#091536" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="360" height="112" fill={`url(#ch_${gid})`} />
          <Polygon points="255,56 170,0 220,0" fill="#FFFFFF" fillOpacity={0.07} />
          <Polygon points="255,56 300,0 355,0" fill="#FDE047" fillOpacity={0.08} />
          <Circle cx="164" cy="24" r="3" fill="#FDE047" fillOpacity={0.75} />
          <Circle cx="342" cy="88" r="4" fill="#38BDF8" fillOpacity={0.5} />
        </Svg>
      </View>

      <View style={w.cheapLeft}>
        <Text style={w.cheapBrand}>MIXI MALL</Text>
        <View style={w.cheapBlueBadge}>
          <Text style={w.cheapBlueText}>SIÊU RẺ</Text>
        </View>
      </View>

      <View style={w.cheapRight}>
        <Text style={w.cheapKicker}>DEAL ĐỒNG GIÁ CHỈ TỪ</Text>
        <View style={w.cheapPriceBox}>
          <ShimmerSheen width={150} delay={900} />
          <Text style={w.cheapPriceText}>99.000Đ</Text>
        </View>
        <View style={w.cheapMorePill}>
          <Text style={w.cheapMoreText}>XEM THÊM ▸</Text>
        </View>
      </View>
    </SpringPressable>
  );
});

const FORTUNES = [
  {
    element: 'MỆNH THỦY · ĐÊM KHUYA CÓ LỘC',
    note: 'Thủy khí sinh tài. Săn Flash Sale 20H–24H, chốt đơn càng sớm voucher càng sâu!',
  },
  {
    element: 'MỆNH KIM · CHỐT ĐƠN CHUẨN GU',
    note: 'Kim tinh chiếu rọi. Gu thời trang & skincare sắc nét, lọc AI ≥ 90% bảo chứng hàng thật!',
  },
  {
    element: 'MỆNH HỎA · SĂN DEAL THẦN TỐC',
    note: 'Hỏa vượng đại cát. Lưu ngay combo Voucher Sàn + Voucher Shop nhân đôi ưu đãi!',
  },
  {
    element: 'MỆNH MỘC · FREESHIP NGẬP TRÀN',
    note: 'Mộc sinh tài lộc. Chốt combo dưỡng da & áo khoác mùa đông nhận ngay Freeship 0Đ!',
  },
];

/**
 * Liquid-smooth Tab 2 ("MIXI Chốt Năm 2026 — Ngũ Hành Khai Vận") with animated bobbing mascot,
 * SVG sunburst stage, and spring-pop fortune reveal!
 */
export const MixiYearEndFortuneView = memo(function MixiYearEndFortuneView({
  products,
  onSelectProduct,
  onGoVouchers,
  onGoSale,
}: {
  products: Product[];
  onSelectProduct: (id: string) => void;
  onGoVouchers: () => void;
  onGoSale: () => void;
}) {
  const { width } = useWindowDimensions();
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [fortuneIdx, setFortuneIdx] = useState(0);
  const bob = useMotionLoop(1300, true, true);
  const draw = useChangePhase(fortuneIdx, 230);
  const mascot = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * bob.get() }] }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: .55 + .45 * draw.get(), transform: [{ scale: .94 + .06 * draw.get() }],
  }));

  function drawNextFortune() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setFortuneIdx((i) => (i + 1) % FORTUNES.length);
  }

  const fortune = FORTUNES[fortuneIdx % FORTUNES.length];
  const cardWidth = Math.max(134, Math.min(158, Math.round(width * 0.39)));

  return (
    <View style={{ gap: 10 }}>
      <View style={w.fortuneStage}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 360 470" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id={`fr_${gid}`} cx="50%" cy="35%" rx="70%" ry="60%">
                <Stop offset="0%" stopColor="#2563EB" />
                <Stop offset="55%" stopColor="#163EB5" />
                <Stop offset="100%" stopColor="#071230" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="360" height="470" fill={`url(#fr_${gid})`} />
            <Polygon points="180,165 0,20 70,0" fill="#FFFFFF" fillOpacity={0.05} />
            <Polygon points="180,165 290,0 360,20" fill="#FFFFFF" fillOpacity={0.05} />
            <Polygon points="180,165 360,150 360,220" fill="#FDE047" fillOpacity={0.05} />
            <Polygon points="180,165 0,150 0,220" fill="#FDE047" fillOpacity={0.05} />
            {/* Decorative soft clouds */}
            <Path d="M-8 250 Q18 228 42 246 Q56 238 66 254 L-8 254 Z" fill="#FFFFFF" fillOpacity={0.14} />
            <Path d="M292 254 Q306 236 326 244 Q346 226 368 254 Z" fill="#FFFFFF" fillOpacity={0.14} />
          </Svg>
        </View>

        <View style={w.fortuneTopBanner}>
          <Text style={w.fortuneTopBannerText}>MỘT NĂM CHỐT ĐƠN · MIXI 2026</Text>
        </View>

        <Text style={w.fortuneHeroTitle}>NGŨ HÀNH{'\n'}KHAI VẬN</Text>

        <View style={w.fortuneMascotStage}>
          <View style={w.floatPctLeft}>
            <Text style={w.floatPctText}>%</Text>
          </View>
          <Animated.View style={[w.fortuneMascotRing, mascot]}>
            <Image
              source={webAsset('/tiki-ui/meta-shortcut-ai.png')}
              style={{ width: 92, height: 92, borderRadius: 46 }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={160}
            />
          </Animated.View>
          <View style={w.floatPctRight}>
            <Ionicons name="sparkles" size={18} color="#FDE047" />
          </View>
        </View>

        <Animated.View style={[w.fortuneResultCard, cardStyle]}>
          <View style={w.fortuneKickerPill}>
            <Text style={w.fortuneKickerText}>QUẺ MỆNH MUA SẮM CỦA BẠN LÀ</Text>
          </View>
          <Text style={w.fortuneElementTitle}>{fortune.element}</Text>
          <View style={w.fortuneExplainPill}>
            <Text style={w.fortuneExplainLabel}>LUẬN GIẢI AI</Text>
          </View>
          <View style={w.fortuneNoteBox}>
            <Text style={w.fortuneNoteText}>{fortune.note}</Text>
          </View>
        </Animated.View>

        <Text style={w.fortuneHashtag}>Chia sẻ cùng hashtag #MIXIChotNam2026</Text>

        <View style={w.fortuneBtnRow}>
          <SpringPressable onPress={drawNextFortune} style={w.fortuneActionBtn}>
            <Ionicons name="shuffle" size={15} color="#0F172A" />
            <Text style={w.fortuneActionText}>RÚT QUẺ KHÁC</Text>
          </SpringPressable>
          <SpringPressable onPress={onGoVouchers} haptic style={w.fortuneActionBtnPrimary}>
            <Text style={w.fortuneActionPrimaryText}>SĂN VOUCHER NGAY ▸</Text>
          </SpringPressable>
        </View>
      </View>

      <SpringPressable
        onPress={onGoSale}
        scaleTo={0.985}
        style={{ width, height: Math.round((width * 9) / 16), backgroundColor: colors.navy }}
      >
        <Image
          source={webAsset('/tiki-ui/banner-real-noel-squad.jpg')}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={180}
        />
      </SpringPressable>

      <FoldedBlueRibbon title="GỢI Ý HỢP MỆNH" highlight="CHỐT ĐƠN ĐỎ VẬN" />

      <View style={w.collectionCard}>
        <FlatList
          horizontal
          data={products.slice(0, 10)}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={w.railContent}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={3}
          decelerationRate="fast"
          renderItem={({ item }) => (
            <EventProductRailCard
              product={item}
              cardWidth={cardWidth}
              onPress={() => onSelectProduct(item.id)}
            />
          )}
        />
      </View>
    </View>
  );
});

const w = StyleSheet.create({
  shimmerBar: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    width: 46,
    backgroundColor: '#FFFFFF33',
  },

  ribbonBlock: { marginTop: 12, marginBottom: 4, gap: 6 },
  primaryRibbonRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  primaryRibbonBar: {
    minWidth: '62%',
    maxWidth: '79%',
    height: 36,
    borderTopRightRadius: 11,
    borderBottomRightRadius: 11,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingLeft: 13,
    paddingRight: 22,
    elevation: 3,
  },
  ribbonSpecularTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: '#BFDBFEAA',
  },
  ribbonBottomGold: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: '#FACC15',
  },
  primaryRibbonText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.35,
  },
  primaryRibbonHighlight: {
    color: '#FDE047',
    fontSize: 15,
    fontWeight: '900',
  },
  ribbonSvgCap: {
    marginLeft: -22,
    marginTop: -2,
  },
  ribbonNote: {
    paddingHorizontal: 13,
    color: colors.muted,
    fontSize: 11.5,
    lineHeight: 16.5,
  },

  foldedOuter: {
    marginTop: 12,
    marginBottom: 4,
    alignItems: 'flex-start',
  },
  foldedContainer: {
    minWidth: '58%',
    maxWidth: '94%',
    height: 36,
    justifyContent: 'center',
    paddingLeft: 12,
    paddingRight: 38,
  },
  foldedInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  foldedRibbonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  foldedRibbonHighlight: { color: '#FDE047', fontWeight: '900' },

  ticketWrap: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2EBF8',
    overflow: 'hidden',
    elevation: 2,
    minHeight: 96,
  },
  ticketWrapCompact: {
    flex: 1,
    minHeight: 132,
  },
  ticketStub: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 6,
    gap: 5,
    overflow: 'hidden',
  },
  ticketStubCompact: {
    width: 54,
    paddingLeft: 4,
  },
  ticketStubNavy: { backgroundColor: '#0F172A' },
  scallopCol: {
    position: 'absolute',
    left: -4,
    top: 4,
    bottom: 4,
    justifyContent: 'space-between',
  },
  scallopDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.canvas,
  },
  perfLine: {
    width: 1,
    alignSelf: 'stretch',
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    marginVertical: 6,
  },
  vipCrownBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    backgroundColor: '#FFFFFF22',
    borderWidth: 1,
    borderColor: '#FDE047BB',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  vipBadgeText: { color: '#FDE047', fontSize: 11.5, fontWeight: '900', letterSpacing: 0.4 },
  stubBrand: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.5 },
  ticketBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 10,
    gap: 8,
  },
  ticketBodyCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 2,
  },
  multBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#EFF6FF',
    borderBottomLeftRadius: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  multBadgeText: { color: colors.blueDeep, fontSize: 10, fontWeight: '800' },
  ticketMain: { color: colors.ink, fontSize: 13.5, fontWeight: '800', lineHeight: 18 },
  ticketMainCompact: { fontSize: 12, lineHeight: 15, paddingRight: 20 },
  ticketSubCompact: { color: colors.ink, fontSize: 10, lineHeight: 13.5 },
  ticketMin: { color: colors.ink, fontSize: 12, fontWeight: '500' },
  ticketMinCompact: { fontSize: 10, color: colors.muted },
  ticketTagBox: {
    alignSelf: 'flex-start',
    borderWidth: 0.9,
    borderColor: '#93C5FD',
    backgroundColor: '#F8FAFF',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginTop: 2,
  },
  ticketTagText: { color: colors.blueDeep, fontSize: 9.5, fontWeight: '700' },
  ticketMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  ticketMetaMuted: { color: colors.muted, fontSize: 11 },
  ticketCondLink: { color: '#2563EB', fontSize: 11, fontWeight: '600' },
  ticketFullBtn: {
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    elevation: 1,
  },
  ticketCompactBtn: {
    backgroundColor: colors.blueDeep,
    paddingVertical: 6.5,
    borderRadius: 5,
    alignItems: 'center',
  },
  ticketBtnSaved: { backgroundColor: '#E2E8F0' },
  ticketBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  ticketBtnTextSaved: { color: '#475569' },
  claimedStamp: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    borderStyle: 'dashed',
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-14deg' }],
  },
  claimedStampText: { color: colors.blueDeep, fontSize: 8.5, fontWeight: '900' },

  collectionCard: {
    marginHorizontal: 8,
    marginVertical: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5ECF6',
    overflow: 'hidden',
    paddingBottom: 12,
    elevation: 2,
  },
  collectionTopRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 7,
  },
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { color: colors.blueDeep, fontSize: 12.5, fontWeight: '700' },
  segTabBar: {
    flexDirection: 'row',
    marginHorizontal: 8,
    marginBottom: 11,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 2,
    position: 'relative',
  },
  segSliderPill: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 2,
    borderRadius: 6,
    overflow: 'hidden',
    elevation: 2,
  },
  segTabItem: {
    flex: 1,
    paddingVertical: 8.5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  segTabText: { color: '#475569', fontSize: 12, fontWeight: '600' },
  segTabTextActive: { color: '#FFFFFF', fontWeight: '800' },
  railContent: { paddingHorizontal: 8, gap: 9 },

  showcaseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#EDF2F7',
    overflow: 'hidden',
    paddingBottom: 7,
  },
  mallHotCard: {
    backgroundColor: '#FFFFFF',
  },
  cardImgBox: {
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRightPctPill: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: '#FEF2F2F2',
    paddingHorizontal: 5.5,
    paddingVertical: 2,
    borderBottomLeftRadius: 7,
  },
  topRightPctText: { color: colors.red, fontSize: 10.5, fontWeight: '800' },
  imgBottomStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 17,
  },
  strip1212: {
    backgroundColor: colors.blueDeep,
    paddingHorizontal: 5,
    justifyContent: 'center',
  },
  strip1212Text: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  stripGold: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 4.5,
    justifyContent: 'center',
  },
  stripGoldText: { color: '#0F172A', fontSize: 8, fontWeight: '900' },
  stripNavy: {
    flex: 1,
    backgroundColor: '#0F172AE0',
    paddingHorizontal: 4.5,
    justifyContent: 'center',
  },
  stripNavyText: { color: '#93C5FD', fontSize: 8, fontWeight: '800' },

  cardBody: { paddingTop: 6, paddingHorizontal: 5, gap: 4 },
  cardTitle: { color: colors.ink, fontSize: 12, lineHeight: 16, fontWeight: '500', minHeight: 32 },
  mallInline: {
    backgroundColor: colors.navy,
    color: '#FDE047',
    fontSize: 9.5,
    fontWeight: '900',
  },
  favInline: {
    backgroundColor: colors.blueDeep,
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  priceInlineRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardPrice: { color: colors.blueDeep, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pctSoftPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 4.5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  pctSoftText: { color: colors.red, fontSize: 10, fontWeight: '700' },
  ratingMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  starPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFFBEB',
    borderWidth: 0.75,
    borderColor: '#FCD34D',
    paddingHorizontal: 4.5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  starPillText: { color: '#92400E', fontSize: 9.5, fontWeight: '700' },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#EFF6FF',
    borderWidth: 0.75,
    borderColor: '#93C5FD',
    paddingHorizontal: 4.5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  verifiedPillText: { color: colors.blueDeep, fontSize: 9.5, fontWeight: '700' },
  soldText: { color: colors.muted, fontSize: 10, flexShrink: 1 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  shopAvatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopAvatarText: { color: colors.blueDeep, fontSize: 9, fontWeight: '900' },
  shopNameText: { color: colors.ink, fontSize: 10.5, fontWeight: '500', flex: 1 },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  etaTeal: { color: '#0D9488', fontSize: 10, fontWeight: '600' },
  etaSep: { color: '#CBD5E1', fontSize: 10 },
  etaLoc: { color: colors.muted, fontSize: 10, flexShrink: 1 },

  giftOutlineTag: {
    alignSelf: 'flex-start',
    borderWidth: 0.75,
    borderColor: '#93C5FD',
    backgroundColor: '#F8FAFF',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  giftOutlineText: { color: colors.blueDeep, fontSize: 9.5, fontWeight: '600' },
  voucherCartFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  quickCartCircle: {
    width: 25,
    height: 25,
    borderRadius: 12.5,
    backgroundColor: colors.blueDeep,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },

  giftCard: {
    paddingVertical: 16,
    paddingHorizontal: 14,
    overflow: 'hidden',
    gap: 10,
  },
  giftTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  giftIconBubble: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    borderWidth: 1.5,
    borderColor: '#FFFFFF88',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  giftHeaderPill: {
    alignItems: 'center',
    backgroundColor: '#091536CC',
    borderWidth: 1,
    borderColor: '#FACC15BB',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
  },
  giftHeaderTop: { color: '#93C5FD', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.4 },
  giftHeaderMain: { color: '#FDE047', fontSize: 13.5, fontWeight: '900', letterSpacing: 0.3 },
  giftCenter: { alignItems: 'center', gap: 10 },
  giftStageWrap: {
    width: 126,
    height: 106,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftAuraCircle: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FDE04728',
    borderWidth: 1.5,
    borderColor: '#FDE04755',
  },
  giftFreePill: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 99,
    elevation: 3,
  },
  giftFreeText: { color: colors.navy, fontSize: 12.5, fontWeight: '800' },
  giftWonBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 9,
    alignItems: 'center',
    gap: 2,
    elevation: 3,
  },
  giftWonTitle: { color: colors.navy, fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  giftWonSub: { color: colors.blueDeep, fontSize: 11, fontWeight: '700' },

  cheapStrip: {
    paddingVertical: 15,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#FACC15',
  },
  cheapLeft: { alignItems: 'center', gap: 5 },
  cheapBrand: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: 0.6 },
  cheapBlueBadge: {
    backgroundColor: '#091536E6',
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 9,
    elevation: 2,
  },
  cheapBlueText: { color: '#FDE047', fontSize: 17, fontWeight: '900', letterSpacing: 0.5 },
  cheapRight: { alignItems: 'center', gap: 4 },
  cheapKicker: { color: '#DBEAFE', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  cheapPriceBox: {
    overflow: 'hidden',
    backgroundColor: '#E11D48',
    borderWidth: 1.5,
    borderColor: '#FDE047',
    paddingHorizontal: 15,
    paddingVertical: 4.5,
    borderRadius: 9,
    elevation: 3,
  },
  cheapPriceText: { color: '#FDE047', fontSize: 21, fontWeight: '900', fontVariant: ['tabular-nums'] },
  cheapMorePill: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 11,
    paddingVertical: 2.5,
    borderRadius: 99,
  },
  cheapMoreText: { color: '#0F172A', fontSize: 10, fontWeight: '900' },

  fortuneStage: {
    paddingHorizontal: 16,
    paddingVertical: 18,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  fortuneTopBanner: {
    backgroundColor: '#FACC15',
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 99,
    elevation: 2,
  },
  fortuneTopBannerText: { color: '#0F172A', fontSize: 11.5, fontWeight: '900', letterSpacing: 0.5 },
  fortuneHeroTitle: {
    color: '#FFFFFF',
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.8,
  },
  fortuneMascotStage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    marginVertical: 4,
  },
  fortuneMascotRing: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 3,
    borderColor: '#FDE047',
    backgroundColor: '#FFFFFF24',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  floatPctLeft: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  floatPctText: { color: '#0F172A', fontSize: 17, fontWeight: '900' },
  floatPctRight: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1E40AF',
    borderWidth: 1.5,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  fortuneResultCard: {
    width: '100%',
    backgroundColor: '#163EB5EE',
    borderWidth: 1.8,
    borderColor: '#93C5FD',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 8,
    elevation: 4,
  },
  fortuneKickerPill: {
    backgroundColor: '#E11D48',
    borderWidth: 1,
    borderColor: '#FDE047',
    paddingHorizontal: 12,
    paddingVertical: 3.5,
    borderRadius: 99,
  },
  fortuneKickerText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.3 },
  fortuneElementTitle: {
    color: '#FDE047',
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
  },
  fortuneExplainPill: {
    backgroundColor: '#091536',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 99,
  },
  fortuneExplainLabel: { color: '#93C5FD', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  fortuneNoteBox: {
    width: '100%',
    backgroundColor: '#0F2A7ACC',
    borderWidth: 1,
    borderColor: '#60A5FA88',
    borderRadius: 12,
    padding: 10,
  },
  fortuneNoteText: { color: '#FFFFFF', fontSize: 12.5, lineHeight: 18, textAlign: 'center', fontWeight: '600' },
  fortuneHashtag: { color: '#BFDBFE', fontSize: 11.5, fontWeight: '600' },
  fortuneBtnRow: { flexDirection: 'row', gap: 10, width: '100%' },
  fortuneActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FACC15',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 99,
    elevation: 2,
  },
  fortuneActionText: { color: '#0F172A', fontSize: 11.5, fontWeight: '900' },
  fortuneActionBtnPrimary: {
    flex: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D9488',
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 99,
    elevation: 2,
  },
  fortuneActionPrimaryText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
});
