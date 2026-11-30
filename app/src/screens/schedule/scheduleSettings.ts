import type { DayPlan } from '../../domain/freeTime'
import { toArabicDigits } from '../../lib/format'

/** Working hours used when the teacher has not set any. */
export const DEFAULT_WORK = { from: '14:00', to: '23:00' }

/** «إجازة من الشغل · ٣ حصة». */
export function dayNote(d: DayPlan, jobOff: boolean): string {
  return [
    d.off && jobOff ? 'إجازة من الشغل والحصص' : d.off ? 'إجازة من الحصص' : jobOff ? 'إجازة من الشغل' : '',
    d.lessons ? `${toArabicDigits(d.lessons)} حصة` : d.off ? '' : 'مفيش حصص',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** How «جدولي» looks; chosen per device, so the phone and the computer can differ. */
export type ScheduleView = 'cards' | 'day' | 'grid' | 'list'

export const SCHEDULE_VIEWS: { id: ScheduleView; label: string; icon: string; hint: string }[] = [
  { id: 'cards', label: 'البطاقات', icon: '▤', hint: 'التصميم الأساسي: بطاقة لكل يوم.' },
  { id: 'day', label: 'يوم بيوم', icon: '▯', hint: 'أنسب للموبايل: يوم واحد بالساعات. دوس على أي معاد تشوف تفاصيله.' },
  { id: 'grid', label: 'شبكة', icon: '▦', hint: 'أنسب للكمبيوتر: الأسبوع كله بالساعات. دوس على أي معاد تشوف تفاصيله.' },
  { id: 'list', label: 'قايمة', icon: '☰', hint: 'سطر لكل معاد: أنسب لو مواعيدك كتير.' },
]

const VIEW_KEY = 'noor-schedule-view'

export function savedView(): ScheduleView {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return SCHEDULE_VIEWS.find((x) => x.id === v)?.id ?? 'cards'
  } catch {
    return 'cards'
  }
}

export function saveView(v: ScheduleView) {
  try {
    localStorage.setItem(VIEW_KEY, v)
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
}
