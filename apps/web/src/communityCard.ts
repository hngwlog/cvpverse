import { composeAvatarFrame } from './game/avatarSprite';
import { CVP_CLASSES, CVP_COHORTS, formatClassCohort, type PlayerAppearance } from './playerProfile';

const GAME_ID_KEY = 'cvp-guest-card-id';

export const CARD_TITLE = 'THẺ CỘNG ĐỒNG CVPVERSE';
export const CARD_NOTICE = 'Thẻ ảo do cộng đồng làm · Không do trường cấp';

export function readOrCreateCardId(): string | undefined {
  try {
    const stored = localStorage.getItem(GAME_ID_KEY);
    if (stored && /^CVP-[0-9A-F]{16}$/.test(stored)) return stored;
  } catch {
    // The card can still work for this session without storage.
  }
  let bytes: Uint8Array;
  try {
    bytes = crypto.getRandomValues(new Uint8Array(8));
  } catch {
    return undefined;
  }
  const id = 'CVP-' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  try {
    localStorage.setItem(GAME_ID_KEY, id);
  } catch {
    // Local storage is optional.
  }
  return id;
}

export function cardAlias(value: string): string | null {
  const alias = value.normalize('NFC').trim().replace(/ +/g, ' ');
  // Do not carry emails, numeric identifiers, dates or invisible controls into the image.
  return alias.length <= 30 && /^(?:\p{L}\p{M}*)+(?:[ '’-](?:\p{L}\p{M}*)+)*$/u.test(alias) ? alias : null;
}

export function cardClassCohort(cohort: string, className: string): string {
  return formatClassCohort(
    CVP_COHORTS.find(option => option.value === cohort)?.value ?? '',
    CVP_CLASSES.find(option => option.value === className)?.value ?? '',
  );
}

interface CommunityCard {
  alias: string;
  gameId: string;
  classCohort: string;
  appearance: PlayerAppearance;
}

export function drawCommunityCard(context: CanvasRenderingContext2D, card: CommunityCard): void {
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 720, 450);
  context.fillStyle = '#17375e';
  context.fillRect(0, 0, 720, 82);
  context.fillStyle = '#f4e5c0';
  context.font = 'bold 27px system-ui, sans-serif';
  context.fillText(CARD_TITLE, 32, 51);
  context.fillStyle = '#edf4ef';
  context.fillRect(32, 110, 180, 224);
  for (const { x, y, width, height, color } of composeAvatarFrame(card.appearance)) {
    context.fillStyle = color;
    context.fillRect(50 + x * 4, 138 + y * 4, width * 4, height * 4);
  }
  context.fillStyle = '#17375e';
  context.font = 'bold 38px system-ui, sans-serif';
  context.fillText(card.alias, 244, 188, 444);
  context.font = '24px system-ui, sans-serif';
  context.fillText(`Mã trò chơi: ${card.gameId}`, 244, 238, 444);
  if (card.classCohort) context.fillText(`Tự khai: ${card.classCohort}`, 244, 280, 444);
  context.fillStyle = '#2c5e4e';
  context.fillRect(0, 366, 720, 84);
  context.fillStyle = '#fff';
  context.fillText(CARD_NOTICE, 32, 418, 656);
}

export async function downloadCommunityCard(card: CommunityCard): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 450;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  drawCommunityCard(context, card);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('PNG unavailable')), 'image/png');
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'the-cong-dong-cvpverse.png';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
