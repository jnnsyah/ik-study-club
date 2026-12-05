const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
const SHORT_MONTHS = [
	'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
	'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
] as const;

export function formatScheduleText(dateIso: string, startTime: string, endTime: string): string {
	const [y, m, d] = dateIso.split('-').map(Number);
	const dt = new Date(y, m - 1, d);
	return `${SHORT_DAYS[dt.getDay()]}, ${dt.getDate()} ${SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear()} • ${startTime} – ${endTime} WIB`;
}

export function parseScheduleText(
	text: string
): { date: string; startTime: string; endTime: string } | null {
	const match = text.match(
		/(\d{1,2})\s+(Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des)\s+(\d{4}).*?(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})/
	);
	if (!match) return null;
	const day = match[1].padStart(2, '0');
	const monthIdx = SHORT_MONTHS.indexOf(match[2] as (typeof SHORT_MONTHS)[number]);
	if (monthIdx === -1) return null;
	const month = String(monthIdx + 1).padStart(2, '0');
	return {
		date: `${match[3]}-${month}-${day}`,
		startTime: match[4],
		endTime: match[5]
	};
}

export function computeMeetingStatus(
	dateIso: string,
	startTime: string,
	endTime: string,
	nowMs = Date.now()
): 'upcoming' | 'active' | 'completed' {
	const start = new Date(`${dateIso}T${startTime}:00+07:00`).getTime();
	const end = new Date(`${dateIso}T${endTime}:00+07:00`).getTime();
	if (nowMs < start) return 'upcoming';
	if (nowMs > end) return 'completed';
	return 'active';
}

export function resolveEffectiveMeetingStatus(
	scheduleText: string,
	fallbackStatus: 'upcoming' | 'active' | 'completed',
	nowMs = Date.now()
): 'upcoming' | 'active' | 'completed' {
	const parsed = parseScheduleText(scheduleText);
	return parsed
		? computeMeetingStatus(parsed.date, parsed.startTime, parsed.endTime, nowMs)
		: fallbackStatus;
}
