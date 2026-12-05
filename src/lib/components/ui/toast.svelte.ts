export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
	id: number;
	variant: ToastVariant;
	title: string;
	message?: string;
}

let nextId = 1;
const items = $state<ToastItem[]>([]);

export function getToasts(): ToastItem[] {
	return items;
}

export function dismissToast(id: number): void {
	const idx = items.findIndex((t) => t.id === id);
	if (idx !== -1) items.splice(idx, 1);
}

const MAX_TOASTS = 3;

export function addToast(
	variant: ToastVariant,
	title: string,
	message?: string,
	duration = 4000
): number {
	while (items.length >= MAX_TOASTS) items.shift();
	const id = nextId++;
	items.push({ id, variant, title, message });
	if (duration > 0 && typeof window !== 'undefined') {
		setTimeout(() => dismissToast(id), duration);
	}
	return id;
}

export const toast = {
	success: (title: string, message?: string, duration?: number) =>
		addToast('success', title, message, duration),
	error: (title: string, message?: string, duration?: number) =>
		addToast('error', title, message, duration),
	warning: (title: string, message?: string, duration?: number) =>
		addToast('warning', title, message, duration),
	info: (title: string, message?: string, duration?: number) =>
		addToast('info', title, message, duration)
};
