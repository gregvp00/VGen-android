import { VGEN_HOSTS } from '../config/hosts';
import { vgenUrls } from '../config/routes';
import { formatMoney, moneyFromMinor } from '../core/currency';
import { slugify } from './entities';
import { resolveVGenMediaUrl } from './media';

type UnknownRecord = Record<string, unknown>;

export interface NotificationInAppTarget {
  readonly kind: 'artist' | 'service' | 'product' | 'showcase';
  readonly handle: string;
  readonly slug?: string;
  readonly id?: string;
}

export interface MappedNotificationFields {
  readonly title: string;
  readonly body: string;
  readonly actorAvatarUrl: string | null;
  readonly previewImageUrl: string | null;
  readonly previewImageWidth?: number;
  readonly previewImageHeight?: number;
  readonly targetUrl: string;
  readonly inAppTarget: NotificationInAppTarget | null;
}

function asRecord(val: unknown): UnknownRecord | null {
  return val !== null && typeof val === 'object' && !Array.isArray(val)
    ? (val as UnknownRecord)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

interface PreviewMediaInfo {
  readonly url: string;
  readonly width?: number;
  readonly height?: number;
}

function firstGalleryMedia(raw: unknown): PreviewMediaInfo | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const first = raw[0];
  if (typeof first === 'string') {
    const url = resolveVGenMediaUrl(first);
    return url ? { url } : null;
  }
  const rec = asRecord(first);
  if (!rec) return null;
  const url = resolveVGenMediaUrl(
    asString(rec.url) ?? asString(rec.thumbnailURL) ?? asString(rec.imageURL),
  );
  if (!url) return null;
  const dims = asRecord(rec.dimensions);
  return {
    url,
    width: asNumber(dims?.width) ?? asNumber(rec.width) ?? undefined,
    height: asNumber(dims?.height) ?? asNumber(rec.height) ?? undefined,
  };
}

/**
 * Decodes VGen's real `GET /user/notifications/latest` notification objects
 * (driven by numeric `activityCode`, `users`, `commissions`, `service`, `product`,
 * `followerUpdate`, `relatedContestData`, etc.) into clean human-readable copy,
 * avatar/preview media, and native/web links.
 */
export function mapVGenNotificationPayload(rec: UnknownRecord): MappedNotificationFields {
  const usersArr = Array.isArray(rec.users) ? rec.users : [];
  const firstUser = asRecord(usersArr[0]);
  const actorName =
    asString(firstUser?.displayName) ?? asString(firstUser?.username) ?? 'VGen Creator';
  const actorHandle = asString(firstUser?.username);
  const actorAvatar = resolveVGenMediaUrl(
    asString(firstUser?.avatarURL) ??
      asString(asRecord(rec.sender)?.avatarURL) ??
      asString(asRecord(rec.actor)?.avatarURL) ??
      asString(rec.avatarURL),
  );

  const followerUpdate = asRecord(rec.followerUpdate);
  const fuServices = Array.isArray(followerUpdate?.services) ? followerUpdate.services : [];
  const fuProducts = Array.isArray(followerUpdate?.products) ? followerUpdate.products : [];
  const batchedFu = Array.isArray(followerUpdate?.batchedFollowerUpdates)
    ? followerUpdate.batchedFollowerUpdates
    : [];
  const batchedNotifs = Array.isArray(rec.batchedNotifications) ? rec.batchedNotifications : [];

  const serviceObj = asRecord(rec.service) ?? asRecord(fuServices[0]);
  const serviceId = asString(serviceObj?.serviceID) ?? asString(serviceObj?.id);
  const serviceName = asString(serviceObj?.serviceName) ?? 'a commission service';
  const serviceSlug = asString(serviceObj?.slug) ?? slugify(serviceName);
  const serviceMedia = firstGalleryMedia(serviceObj?.galleryItems ?? serviceObj?.showcaseItems);
  const servicePreview = serviceMedia?.url ?? null;

  const productObj = asRecord(rec.product) ?? asRecord(fuProducts[0]);
  const productId =
    asString(productObj?.productID) ?? asString(rec.relatedProductID) ?? asString(productObj?.id);
  const productName = asString(productObj?.productName) ?? 'a shop product';
  const productSlug = asString(productObj?.slug) ?? slugify(productName);
  const productMedia = firstGalleryMedia(productObj?.galleryItems ?? productObj?.images);
  const productPreview = productMedia?.url ?? null;

  const showcaseObj = asRecord(rec.showcase);
  const showcaseId = asString(showcaseObj?.showcaseID) ?? asString(rec.relatedShowcaseID);
  const showcaseTitle = asString(showcaseObj?.title) ?? 'your showcase';
  const showcaseSlug = asString(showcaseObj?.slug) ?? slugify(showcaseTitle);
  const showcaseMedia = firstGalleryMedia(showcaseObj?.showcaseItems);
  const showcasePreview = showcaseMedia?.url ?? null;

  const commissionsArr = Array.isArray(rec.commissions) ? rec.commissions : [];
  const commObj = asRecord(commissionsArr[0]);
  const projectName = asString(commObj?.projectName) ?? 'Commission';
  const clientName = asString(commObj?.clientName) ?? actorName;
  const relatedCommIds = Array.isArray(rec.relatedCommissionIDs) ? rec.relatedCommissionIDs : [];
  const firstCommId = asString(relatedCommIds[0]) ?? asString(commObj?.commissionID);

  const orderObj = asRecord(rec.order);
  const orderProducts = Array.isArray(orderObj?.products) ? orderObj.products : [];
  const orderId = asString(rec.relatedOrderID) ?? asString(orderObj?.orderID);

  const relCommData = asRecord(rec.relatedCommissionData);
  const relOrderData = asRecord(rec.relatedOrderData);
  const relContest = asRecord(rec.relatedContestData);
  const relArtSwap = asRecord(rec.relatedArtSwapData);
  const relQuest = asRecord(rec.relatedQuestData);
  const relChar = asRecord(rec.relatedCharacterData);
  const bundleObj = asRecord(rec.bundle);

  const commissionUrl = firstCommId
    ? `${VGEN_HOSTS.web}/commissions/${encodeURIComponent(firstCommId)}`
    : `${VGEN_HOSTS.web}/commissions`;
  const artistUrl = actorHandle ? vgenUrls.canonicalArtist(actorHandle) : `${VGEN_HOSTS.web}/notifications`;
  const serviceUrl =
    actorHandle && serviceId
      ? vgenUrls.canonicalService(actorHandle, serviceSlug, serviceId)
      : artistUrl;
  const productUrl =
    actorHandle && productId
      ? vgenUrls.canonicalProduct(actorHandle, productSlug, productId)
      : productId
        ? `${VGEN_HOSTS.web}/shop/product/${encodeURIComponent(productId)}`
        : artistUrl;
  const showcaseUrl =
    actorHandle && showcaseId
      ? vgenUrls.canonicalShowcase(actorHandle, showcaseSlug, showcaseId)
      : artistUrl;
  const contestSlug = asString(relContest?.slug);
  const contestUrl = contestSlug
    ? `${VGEN_HOSTS.web}/challenge/${encodeURIComponent(contestSlug)}`
    : vgenUrls.challenge();

  const artistInApp: NotificationInAppTarget | null = actorHandle
    ? { kind: 'artist', handle: actorHandle }
    : null;
  const serviceInApp: NotificationInAppTarget | null =
    actorHandle && serviceId
      ? { kind: 'service', handle: actorHandle, slug: serviceSlug, id: serviceId }
      : artistInApp;
  const productInApp: NotificationInAppTarget | null =
    actorHandle && productId
      ? { kind: 'product', handle: actorHandle, slug: productSlug, id: productId }
      : artistInApp;
  const showcaseInApp: NotificationInAppTarget | null =
    actorHandle && showcaseId
      ? { kind: 'showcase', handle: actorHandle, slug: showcaseSlug, id: showcaseId }
      : artistInApp;

  const primaryMedia = productMedia ?? serviceMedia ?? showcaseMedia;
  const previewImageUrl = primaryMedia?.url ?? null;
  const attachDims = (res: MappedNotificationFields): MappedNotificationFields => {
    if (!res.previewImageUrl) return res;
    const matched =
      res.previewImageUrl === productMedia?.url
        ? productMedia
        : res.previewImageUrl === serviceMedia?.url
          ? serviceMedia
          : res.previewImageUrl === showcaseMedia?.url
            ? showcaseMedia
            : primaryMedia;
    return {
      ...res,
      previewImageWidth: matched?.width,
      previewImageHeight: matched?.height,
    };
  };

  return attachDims(
    mapVGenNotificationInner({
      rec,
      actorName,
      actorHandle,
      actorAvatar,
      usersArr,
      batchedFu,
      batchedNotifs,
      serviceObj,
      serviceId,
      serviceName,
      servicePreview,
      productObj,
      productId,
      productName,
      productPreview,
      showcaseId,
      showcaseTitle,
      commObj,
      projectName,
      clientName,
      firstCommId,
      orderObj,
      orderProducts,
      orderId,
      relCommData,
      relOrderData,
      relContest,
      relArtSwap,
      relQuest,
      relChar,
      bundleObj,
      commissionUrl,
      artistUrl,
      serviceUrl,
      productUrl,
      showcaseUrl,
      contestSlug,
      contestUrl,
      artistInApp,
      serviceInApp,
      productInApp,
      showcaseInApp,
      previewImageUrl,
    }),
  );
}

function mapVGenNotificationInner(ctx: {
  rec: UnknownRecord;
  actorName: string;
  actorHandle: string | null;
  actorAvatar: string | null;
  usersArr: unknown[];
  batchedFu: unknown[];
  batchedNotifs: unknown[];
  serviceObj: UnknownRecord | null;
  serviceId: string | null;
  serviceName: string;
  servicePreview: string | null;
  productObj: UnknownRecord | null;
  productId: string | null;
  productName: string;
  productPreview: string | null;
  showcaseId: string | null;
  showcaseTitle: string;
  commObj: UnknownRecord | null;
  projectName: string;
  clientName: string;
  firstCommId: string | null;
  orderObj: UnknownRecord | null;
  orderProducts: unknown[];
  orderId: string | null;
  relCommData: UnknownRecord | null;
  relOrderData: UnknownRecord | null;
  relContest: UnknownRecord | null;
  relArtSwap: UnknownRecord | null;
  relQuest: UnknownRecord | null;
  relChar: UnknownRecord | null;
  bundleObj: UnknownRecord | null;
  commissionUrl: string;
  artistUrl: string;
  serviceUrl: string;
  productUrl: string;
  showcaseUrl: string;
  contestSlug: string | null;
  contestUrl: string;
  artistInApp: NotificationInAppTarget | null;
  serviceInApp: NotificationInAppTarget | null;
  productInApp: NotificationInAppTarget | null;
  showcaseInApp: NotificationInAppTarget | null;
  previewImageUrl: string | null;
}): MappedNotificationFields {
  const {
    rec,
    actorName,
    actorHandle,
    actorAvatar,
    usersArr,
    batchedFu,
    batchedNotifs,
    serviceObj,
    serviceId,
    serviceName,
    servicePreview,
    productObj,
    productId,
    productName,
    productPreview,
    showcaseId,
    showcaseTitle,
    commObj,
    projectName,
    clientName,
    firstCommId,
    orderObj,
    orderProducts,
    orderId,
    relCommData,
    relOrderData,
    relContest,
    relArtSwap,
    relQuest,
    relChar,
    bundleObj,
    commissionUrl,
    artistUrl,
    serviceUrl,
    productUrl,
    showcaseUrl,
    contestSlug,
    contestUrl,
    artistInApp,
    serviceInApp,
    productInApp,
    showcaseInApp,
    previewImageUrl,
  } = ctx;
  const activityCode = asNumber(rec.activityCode);

  if (activityCode !== null) {
    switch (activityCode) {
      case 1:
        return {
          title: `${actorName} marked your commission as WIP`,
          body: `${projectName} from ${actorName} — they'll be in touch soon!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 2:
        return {
          title: `${actorName} sent you a new Proposal`,
          body: `${projectName} from ${actorName} — check it out!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 3: {
        const reason = asString(relCommData?.rejectionReason);
        return {
          title: `${actorName} declined your Request`,
          body: reason ? `They said: "${reason}"` : `${projectName} from ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      }
      case 13:
        return {
          title: `${actorName} moved your Request to Waitlist`,
          body: `${projectName} from ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 18: {
        const idx = asNumber(relCommData?.milestoneIndex);
        return {
          title: `${actorName} requested payment`,
          body: `${idx ? `Milestone ${idx} · ` : ''}${projectName} from ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      }
      case 19:
        return {
          title: `Reminder to accept your Proposal`,
          body: `${projectName} from ${actorName} so they can get started ASAP!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 20:
        return {
          title: `Reminder to fund your next milestone`,
          body: `Fund your milestone so ${actorName} can continue working on ${projectName}.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 21:
        return {
          title: `${actorName} finished your commission!`,
          body: `Check out your Final Deliverables for ${projectName}.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 22:
        return {
          title: `${actorName} added new Verified Media`,
          body: `${projectName} — check if it looks right!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 23:
        return {
          title: `${actorName} published a Verified Showcase`,
          body: `${projectName} from ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: showcaseUrl,
          inAppTarget: showcaseInApp,
        };
      case 29:
      case 49:
        return {
          title: `New Commission Request from ${actorName}`,
          body: `Request for ${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 30:
        return {
          title: `Commission confirmed & in queue`,
          body: `Your commission with ${actorName} (${projectName}) is confirmed.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 31: {
        const reason = asString(relCommData?.rejectionReason);
        return {
          title: `${actorName} cancelled their Request`,
          body: reason ? `They said: "${reason}"` : projectName,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      }
      case 33: {
        const idx = asNumber(relCommData?.milestoneIndex);
        return {
          title: `${idx ? `Milestone ${idx}` : 'Commission'} confirmed & in queue`,
          body: `${projectName} with ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      }
      case 36:
        return {
          title: `${actorName} left a Review for you!`,
          body: `${clientName}'s ${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 40:
        return {
          title: `Commission with ${actorName} was closed`,
          body: `${projectName} from ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 46:
        return {
          title: `1 more day to leave a review for ${actorName}`,
          body: `${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 47:
        return {
          title: `Leave a review for ${actorName}`,
          body: `${projectName} from ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 48:
        return {
          title: `${actorName} left a review`,
          body: `Read their review for ${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 56:
        return {
          title: `Bank withdrawal initiated via Stripe`,
          body: `Check your Creator Wallet on VGen for payout details.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: `${VGEN_HOSTS.web}/creator/wallet`,
          inAppTarget: null,
        };
      case 76: {
        const others = batchedNotifs.length;
        return {
          title:
            others > 0
              ? `${actorName} and ${others} ${others === 1 ? 'other' : 'others'} liked your showcase`
              : `${actorName} liked your showcase`,
          body: showcaseTitle,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: showcaseUrl,
          inAppTarget: showcaseInApp,
        };
      }
      case 77:
      case 79:
      case 82:
      case 151:
        return {
          title:
            activityCode === 77
              ? 'Guaranteed Delivery date has passed'
              : activityCode === 79
                ? 'Final delivery due by midnight tonight'
                : activityCode === 151
                  ? '1 day until Guaranteed Delivery'
                  : '7 days until Guaranteed Delivery',
          body: `${clientName}'s ${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 91: {
        const extra = batchedFu.length;
        return {
          title:
            extra > 1
              ? `${actorName} opened commissions for ${extra + 1} services!`
              : extra === 1
                ? `${actorName} opened ${serviceName} + 1 other service!`
                : `${actorName} opened commissions!`,
          body: `${serviceName} — request while slots are open!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: servicePreview ?? previewImageUrl,
          targetUrl: extra > 0 ? artistUrl : serviceUrl,
          inAppTarget: extra > 0 ? artistInApp : serviceInApp,
        };
      }
      case 102:
        return {
          title: 'ACTION REQUIRED: Stripe alert',
          body: 'You have an alert from Stripe — check your VGen payout settings.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: `${VGEN_HOSTS.web}/creator/wallet`,
          inAppTarget: null,
        };
      case 106:
        return {
          title: 'Set up your Artist Dashboard!',
          body: 'Ready to open commissions on VGen? Complete your creator quests.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: `${VGEN_HOSTS.web}/quests`,
          inAppTarget: null,
        };
      case 107: {
        const others = batchedNotifs.length;
        return {
          title:
            others > 0
              ? `${actorName} and ${others} ${others === 1 ? 'other' : 'others'} followed you`
              : `${actorName} followed you`,
          body: actorHandle ? `@${actorHandle}` : 'View their VGen profile',
          actorAvatarUrl: actorAvatar,
          previewImageUrl: null,
          targetUrl: artistUrl,
          inAppTarget: artistInApp,
        };
      }
      case 108: {
        const extra = batchedFu.length;
        return {
          title:
            extra > 1
              ? `${actorName} opened waitlist for ${extra + 1} services!`
              : `${actorName} opened their waitlist!`,
          body: extra === 1 ? `${serviceName} + 1 other service` : serviceName,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: servicePreview ?? previewImageUrl,
          targetUrl: extra > 0 ? artistUrl : serviceUrl,
          inAppTarget: extra > 0 ? artistInApp : serviceInApp,
        };
      }
      case 110:
        return {
          title: `${actorName} sent you a boost!`,
          body: `${clientName}'s ${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 113:
        return {
          title: `${actorName} used your VGen invite code!`,
          body: 'They unlocked their artist dashboard on VGen.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl: null,
          targetUrl: artistUrl,
          inAppTarget: artistInApp,
        };
      case 118:
        return {
          title: `${actorName} added new Final Deliverables`,
          body: `${projectName} — check out your updated files!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 120:
      case 121:
      case 122:
        return {
          title:
            activityCode === 121
              ? 'Payment plan was updated'
              : activityCode === 122
                ? '1 hour left on Payment Plan revision'
                : `${actorName} requested to update your payment plan`,
          body: `${projectName} with ${actorName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 124:
      case 125:
        return {
          title:
            activityCode === 124
              ? 'Milestone funds released'
              : `${actorName} requested milestone funds release`,
          body: `${projectName}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: commissionUrl,
          inAppTarget: null,
        };
      case 126:
      case 127:
      case 130:
      case 131:
      case 132:
      case 133:
      case 134:
      case 135:
      case 163:
      case 164:
      case 165: {
        const charName =
          asString(asRecord(rec.character)?.displayName) ??
          asString(relChar?.characterDisplayName) ??
          'a character';
        return {
          title:
            activityCode === 126
              ? `${actorName} submitted fanwork to ${charName}`
              : activityCode === 127
                ? `${actorName} added artwork to ${charName}'s gallery`
                : activityCode === 130
                  ? `${actorName} updated Owner of ${charName}`
                  : activityCode === 132 || activityCode === 133
                    ? `Your work is now featured in ${charName}'s gallery`
                    : activityCode === 165
                      ? `${actorName} followed ${charName}`
                      : `Character update: ${charName}`,
          body: actorHandle ? `From @${actorHandle}` : 'View on VSONA / VGen',
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: `${VGEN_HOSTS.vsona}`,
          inAppTarget: null,
        };
      }
      case 136:
        return {
          title: `Want another look at ${productName}?`,
          body: `From ${actorName}'s digital shop`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: productUrl,
          inAppTarget: productInApp,
        };
      case 137: {
        const count = orderProducts.length || 1;
        return {
          title:
            count === 1
              ? `${productName} is ready for download!`
              : `${count} items are ready for download!`,
          body: `Get your digital files from ${actorName}'s shop now.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: orderId
            ? `${VGEN_HOSTS.web}/shop/orders/${encodeURIComponent(orderId)}`
            : productUrl,
          inAppTarget: null,
        };
      }
      case 138: {
        const count = orderProducts.length || 1;
        const totalMinor =
          (asNumber(orderObj?.totalCost) ?? 0) + (asNumber(orderObj?.taxesAndFees) ?? 0);
        const cur = asString(orderObj?.currency) ?? 'USD';
        const priceStr =
          totalMinor > 0 ? ` for ${formatMoney(moneyFromMinor(totalMinor, cur))}` : '';
        return {
          title: `${actorName} bought ${count === 1 ? '1 item' : `${count} items`} from your shop!`,
          body: `${productName}${priceStr}`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: orderId
            ? `${VGEN_HOSTS.web}/shop/orders/${encodeURIComponent(orderId)}`
            : `${VGEN_HOSTS.web}/creator/shop`,
          inAppTarget: null,
        };
      }
      case 140:
        return {
          title: `${actorName} left a Review for ${productName}!`,
          body: 'Check out the new buyer review on your shop listing.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: productUrl,
          inAppTarget: productInApp,
        };
      case 141:
        return {
          title: `${actorName} listed a new product preview!`,
          body: productName,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: productUrl,
          inAppTarget: productInApp,
        };
      case 143:
        return {
          title: `${productName} has updated deliverables!`,
          body: `Get your new files from ${actorName}'s shop.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: orderId
            ? `${VGEN_HOSTS.web}/shop/orders/${encodeURIComponent(orderId)}`
            : productUrl,
          inAppTarget: null,
        };
      case 144:
      case 145:
      case 146: {
        const prompt = asString(relContest?.prompt) ?? '#VGenChallenge';
        const emoji = asString(relContest?.promptEmoji) ?? '';
        return {
          title:
            activityCode === 144
              ? `Voting has begun for #VGenChallenge ${emoji}`.trim()
              : activityCode === 145
                ? `Voting ended for #VGenChallenge ${emoji}`.trim()
                : `Winners are in for #VGenChallenge ${emoji}`.trim(),
          body: prompt,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: contestUrl,
          inAppTarget: null,
        };
      }
      case 147: {
        const slots = asRecord(asRecord(serviceObj?.availability)?.slots);
        const rem = asNumber(slots?.totalRemaining);
        return {
          title: `${serviceName} just opened up!`,
          body:
            rem === 1
              ? `Send a request to ${actorName} — only 1 slot left!`
              : rem && rem > 1
                ? `Send a request to ${actorName} — ${rem} slots left!`
                : `Send a request to ${actorName} while you can!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: servicePreview ?? previewImageUrl,
          targetUrl: serviceUrl,
          inAppTarget: serviceInApp,
        };
      }
      case 148: {
        const slots = asRecord(asRecord(serviceObj?.availability)?.slots);
        const rem = asNumber(slots?.totalRemaining);
        return {
          title: `Join the waitlist for ${serviceName}`,
          body:
            rem && rem > 0
              ? `From ${actorName} — room for ${rem} on the waitlist!`
              : `From ${actorName} — join while you can!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: servicePreview ?? previewImageUrl,
          targetUrl: serviceUrl,
          inAppTarget: serviceInApp,
        };
      }
      case 149: {
        const extra = usersArr.length > 1 ? ` and ${usersArr.length - 1} more` : '';
        return {
          title: `${actorName}${extra} joined your ping list`,
          body: `${serviceName} — open or waitlist it now!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: servicePreview ?? previewImageUrl,
          targetUrl: serviceUrl,
          inAppTarget: serviceInApp,
        };
      }
      case 150: {
        const count = asNumber(relOrderData?.productCount) ?? 1;
        return {
          title:
            count === 1
              ? `You left ${productName} in your cart`
              : `You left ${count} items in your cart`,
          body: `From ${actorName}'s shop — don't forget to checkout!`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: `${VGEN_HOSTS.web}/shop/cart`,
          inAppTarget: count === 1 ? productInApp : null,
        };
      }
      case 152: {
        const bName = asString(bundleObj?.bundleName) ?? 'A shop bundle';
        return {
          title: `${bName} is now inactive`,
          body: 'A product in this bundle sold out — reconfigure your bundle on VGen.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: `${VGEN_HOSTS.web}/creator/bundles`,
          inAppTarget: null,
        };
      }
      case 154:
        return {
          title: `Congratulations! You're a Verified Artist!`,
          body: 'Enjoy your new Verified badge and benefits on VGen.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl: null,
          targetUrl: `${VGEN_HOSTS.web}/quests`,
          inAppTarget: null,
        };
      case 155: {
        const days = asNumber(relQuest?.daysUntilMaintenancePeriodEnd);
        return {
          title: `Star Seller status reminder`,
          body: days
            ? `${days} days left to meet all 4 requirements to keep Star Seller.`
            : 'Check your Star Seller quest progress on VGen.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl: null,
          targetUrl: `${VGEN_HOSTS.web}/quests?quest=starSeller`,
          inAppTarget: null,
        };
      }
      case 156:
        return {
          title: `${productName} is now live!`,
          body: `Available for purchase from ${actorName}'s shop.`,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: productUrl,
          inAppTarget: productInApp,
        };
      case 157: {
        const extra = usersArr.length > 1 ? ` and ${usersArr.length - 1} more` : '';
        return {
          title: `${actorName}${extra} joined your product ping list`,
          body: productName,
          actorAvatarUrl: actorAvatar,
          previewImageUrl: productPreview ?? previewImageUrl,
          targetUrl: productUrl,
          inAppTarget: productInApp,
        };
      }
      case 172:
      case 173:
      case 174: {
        const verb =
          activityCode === 172
            ? 'replied'
            : activityCode === 173
              ? 'edited their reply'
              : 'removed their reply';
        const isReq = asString(rec.notificationCategory) === 'MY_REQUESTS';
        return {
          title: `${actorName} ${verb} to your review`,
          body: isReq ? `${clientName}'s ${projectName}` : productName,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: isReq ? commissionUrl : productUrl,
          inAppTarget: isReq ? null : productInApp,
        };
      }
      case 175:
      case 176: {
        const prompt = asString(relContest?.prompt) ?? '#VGenChallenge';
        return {
          title:
            activityCode === 175
              ? `Your #VGenChallenge entry was removed`
              : `Please edit your #VGenChallenge submission`,
          body: prompt,
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: contestUrl,
          inAppTarget: null,
        };
      }
      case 178:
        return {
          title: 'ACTION REQUIRED: Verification Application issue',
          body: 'Review your VGen Verification Application before auto-rejection.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl: null,
          targetUrl: `${VGEN_HOSTS.web}/creator`,
          inAppTarget: null,
        };
      case 189:
      case 190: {
        const swapTitle = asString(relArtSwap?.title) ?? 'VGen ArtSwap';
        const swapSlug = asString(relArtSwap?.slug);
        return {
          title:
            activityCode === 190
              ? `You have mail from ${swapTitle}!`
              : `Update from ${swapTitle}`,
          body:
            activityCode === 190
              ? "Come view your Giftee's letter on VGen."
              : 'Thank you for your interest in participating.',
          actorAvatarUrl: actorAvatar,
          previewImageUrl,
          targetUrl: swapSlug
            ? `${VGEN_HOSTS.web}/artswap/${encodeURIComponent(swapSlug)}`
            : `${VGEN_HOSTS.web}/notifications`,
          inAppTarget: null,
        };
      }
      default:
        break;
    }
  }

  // Generic structured fallback for any explicit title/message or newer activityCodes
  const explicitTitle = asString(rec.title) ?? asString(rec.heading) ?? asString(rec.subject);
  const explicitBody =
    asString(rec.message) ?? asString(rec.body) ?? asString(rec.text) ?? asString(rec.description);
  const rawLink =
    asString(rec.url) ??
    asString(rec.link) ??
    asString(rec.href) ??
    asString(rec.redirectURL) ??
    asString(rec.actionUrl);

  const fallbackTitle =
    explicitTitle ??
    (asString(productObj?.productName)
      ? `${actorName} · ${productObj!.productName}`
      : asString(serviceObj?.serviceName)
        ? `${actorName} · ${serviceObj!.serviceName}`
        : asString(commObj?.projectName)
          ? `${actorName} · ${commObj!.projectName}`
          : asString(relContest?.prompt)
            ? `#VGenChallenge: ${relContest!.prompt}`
            : asString(relArtSwap?.title)
              ? `${relArtSwap!.title}`
              : actorHandle
                ? `Update from ${actorName}`
                : 'VGen Update');

  const fallbackBody =
    explicitBody ??
    (asString(rec.notificationCategory)
      ? `Category: ${String(rec.notificationCategory).replace(/_/g, ' ').toLowerCase()}`
      : '');

  const targetUrl = rawLink
    ? rawLink.startsWith('http')
      ? rawLink
      : vgenUrls.canonicalCheckout(rawLink)
    : productId
      ? productUrl
      : serviceId
        ? serviceUrl
        : firstCommId
          ? commissionUrl
          : contestSlug
            ? contestUrl
            : artistUrl;

  const inAppTarget = productId
    ? productInApp
    : serviceId
      ? serviceInApp
      : showcaseId
        ? showcaseInApp
        : artistInApp;

  return {
    title: fallbackTitle,
    body: fallbackBody,
    actorAvatarUrl: actorAvatar,
    previewImageUrl,
    targetUrl,
    inAppTarget,
  };
}
