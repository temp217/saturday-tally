// A training: one QR code, its tallies and its report time.
import { LAGOS } from '../Config/AppSettings.js';

export const dueAt = (day, time) => Date.parse(`${day}T${time}:00Z`) - LAGOS;
export const isOpen = m => !!m.open && !m.reported_at && Date.now() < m.report_at;
