import {
  Activity, AlarmClock, AppWindow, Binary, BookCopy, Braces, Brush, Calculator, CalendarClock, CalendarDays, ChartNoAxesGantt, Clapperboard, ClipboardList, Coffee, Coins, Cpu, Crop, Dices, FileArchive, FileDiff, FileImage, FileLock2, FilePenLine,
  Files, Fingerprint, FolderTree, Globe, ImageDown, KeyRound, Languages, LetterText, Mic, MousePointerClick, Network, Pipette, QrCode, Regex, Rocket, Ruler, Scale, ScanText, Send, StickyNote, TextCursorInput, TextQuote, Timer, Video, WalletMinimal, WandSparkles,
  type LucideIcon,
} from 'lucide-react'

export const TOOL_ICONS: Record<string, LucideIcon> = {
  Activity, AlarmClock, AppWindow, Binary, BookCopy, Braces, Brush, Calculator, CalendarClock, CalendarDays, ChartNoAxesGantt, Clapperboard, ClipboardList, Coffee, Coins, Cpu, Crop, Dices, FileArchive, FileDiff, FileImage, FileLock2, FilePenLine,
  Files, Fingerprint, FolderTree, Globe, ImageDown, KeyRound, Languages, LetterText, Mic, MousePointerClick, Network, Pipette, QrCode, Regex, Rocket, Ruler, Scale, ScanText, Send, StickyNote, TextCursorInput, TextQuote, Timer, Video, WalletMinimal, WandSparkles,
}
export function ToolIcon({ name, size = 18 }: { name: string; size?: number }) {
  const I = TOOL_ICONS[name] ?? Files
  return <I size={size} strokeWidth={1.75} aria-hidden />
}
