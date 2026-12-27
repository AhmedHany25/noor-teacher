/**
 * Sending to a student's WhatsApp: the group (or number) written in the student's details, «تذكير الحلقة يتبعت على».
 * WhatsApp lets a link write a ready message only in a chat with a number; a group link only opens the group, so
 * there the message is copied first, to paste. A file (the mistakes picture, the video) goes through the phone's
 * share sheet, where the teacher picks WhatsApp and the group; a computer without one downloads the file and opens
 * the chat, to drop it in.
 */
import { useState } from 'react'
import { toArabicDigits } from '../lib/format'
import { chatUrl, messageUrl, type SendTarget } from '../lib/whatsappSend'

/** «بيتبعت على: …» above the buttons. */
export function SendTargetLine({ target }: { target: SendTarget }) {
  if (!target) return <p className="field-hint">مفيش جروب ولا رقم في بيانات الطالب، فهتختار المحادثة بنفسك. تقدر تضيفهم من «تعديل البيانات» في صفحة الطالب.</p>
  return (
    <p className="send-to">
      بيتبعت على:{' '}
      {'group' in target ? (
        <b>جروب الطالب</b>
      ) : (
        <b>
          <bdi dir="ltr">+{toArabicDigits(target.phone)}</bdi>
        </b>
      )}
    </p>
  )
}

/** The green «إرسال الرسالة على واتساب»: a number gets the text written; a group gets it copied, then opens. */
export function SendMessageButton({ target, text, onSent, label = 'إرسال الرسالة على واتساب' }: { target: SendTarget; text: string; onSent?: () => void; label?: string }) {
  const [copied, setCopied] = useState(false)
  const group = !!target && 'group' in target
  return (
    <>
      <a
        href={messageUrl(target, text)}
        target="_blank"
        rel="noreferrer"
        className="btn btn-primary btn-wa-send"
        onClick={() => {
          if (group) {
            void navigator.clipboard?.writeText(text).catch(() => {})
            setCopied(true)
          }
          onSent?.()
        }}
      >
        {label}
      </a>
      {group && (
        <p className="field-hint send-hint" aria-live="polite">
          {copied ? 'الرسالة اتنسخت ✓ دوس مطوّلًا في خانة الكتابة في الجروب واختار «لصق».' : 'واتساب مش بيسمح الرسالة تتكتب جاهزة في جروب، فالزرار بينسخها ويفتح الجروب، وانت تلصقها.'}
        </p>
      )}
    </>
  )
}

/** Can this device hand `file` to WhatsApp through the share sheet? */
const canShare = (file: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

/**
 * The green «إرسال الصورة/الفيديو على واتساب», and «تنزيل». `it`: the file's name in the hint, and whether the
 * word is feminine (الصورة) or not (الفيديو), for the verbs: «الصورة هتنزل», «الفيديو هينزل».
 */
export function SendFileButton({ target, file, url, label, it }: { target: SendTarget; file: File; url: string; label: string; it: { name: string; feminine: boolean } }) {
  const [done, setDone] = useState(false)
  const share = canShare(file)
  const group = !!target && 'group' in target
  // «الجروب» is masculine, «المحادثة» feminine.
  const where = group ? 'الجروب' : 'المحادثة'
  const f = (yes: boolean, fem: string, masc: string) => (yes ? fem : masc)
  async function send() {
    if (share) {
      try {
        await navigator.share({ files: [file], title: file.name })
      } catch {
        // Closed the share sheet, or sharing failed: «تنزيل» stays there.
      }
      return
    }
    // No share sheet (a computer): the file is downloaded and the chat opens, to drop it in.
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    window.open(chatUrl(target), '_blank', 'noopener')
    setDone(true)
  }
  const hint = share
    ? `بتفتح قايمة المشاركة و${it.name} ${f(it.feminine, 'جاهزة', 'جاهز')}: اختار واتساب، وبعدين ${group ? 'جروب الطالب' : 'المحادثة'}.`
    : done
      ? `${it.name} ${f(it.feminine, 'نزلت', 'نزل')} على الجهاز: اسحب${f(it.feminine, 'ها', 'ه')} من التنزيلات جوه ${where} اللي ${f(!group, 'فتحت', 'فتح')} على واتساب.`
      : `${it.name} ${f(it.feminine, 'هتنزل', 'هينزل')} على الجهاز، و${where} ${f(!group, 'هتفتح', 'هيفتح')} على واتساب، وانت تسحب ${it.name} جوه ${where}.`
  return (
    <>
      <div className="form-actions">
        <button type="button" className="btn btn-primary btn-wa-send" onClick={() => void send()}>
          {label}
        </button>
        <a className="btn btn-quiet" href={url} download={file.name}>
          تنزيل
        </a>
      </div>
      <p className="field-hint send-hint" aria-live="polite">
        {hint}
      </p>
    </>
  )
}
