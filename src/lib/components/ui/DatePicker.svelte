<script lang="ts">
	interface Props {
		date?: string; // YYYY-MM-DD
		startTime?: string; // HH:MM
		endTime?: string; // HH:MM
		withTime?: boolean;
		label?: string;
		placeholder?: string;
		onapply?: (payload: { date: string; startTime: string; endTime: string }) => void;
		class?: string;
	}

	let {
		date = $bindable(''),
		startTime = $bindable('15:00'),
		endTime = $bindable('17:00'),
		withTime = true,
		label,
		placeholder = 'Pilih tanggal',
		onapply,
		class: className = ''
	}: Props = $props();

	const MONTHS = [
		'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
		'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
	];
	const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
	const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
	const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

	const today = new Date();
	const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());

	let open = $state(false);
	let rootEl: HTMLDivElement | undefined = $state();
	let triggerEl: HTMLButtonElement | undefined = $state();
	let popoverStyle = $state('');
	let viewYear = $state(today.getFullYear());
	let viewMonth = $state(today.getMonth());
	let draftDate = $state('');
	let draftStart = $state('15:00');
	let draftEnd = $state('17:00');

	function toIso(y: number, m: number, d: number): string {
		return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
	}

	function parseIso(iso: string): Date | null {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
		const [y, m, d] = iso.split('-').map(Number);
		return new Date(y, m - 1, d);
	}

	const displayLabel = $derived.by(() => {
		const parsed = parseIso(date);
		if (!parsed) return placeholder;
		const base = `${SHORT_DAYS[parsed.getDay()]}, ${parsed.getDate()} ${SHORT_MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`;
		return withTime ? `${base} • ${startTime} – ${endTime} WIB` : base;
	});

	const calendarCells = $derived.by(() => {
		const firstDay = new Date(viewYear, viewMonth, 1);
		// Monday-first offset (0 = Mon ... 6 = Sun)
		const offset = (firstDay.getDay() + 6) % 7;
		const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
		const cells: { day: number; iso: string }[] = [];

		for (let i = 0; i < offset; i++) cells.push({ day: 0, iso: `empty-${i}` });
		for (let d = 1; d <= daysInMonth; d++) {
			cells.push({ day: d, iso: toIso(viewYear, viewMonth, d) });
		}
		return cells;
	});

	function openPopover() {
		if (open) {
			open = false;
			return;
		}
		if (triggerEl) {
			const rect = triggerEl.getBoundingClientRect();
			const spaceBelow = window.innerHeight - rect.bottom;
			const top = spaceBelow >= 360 ? rect.bottom + 8 : Math.max(8, rect.top - 360);
			popoverStyle = `top:${top}px;left:${Math.min(rect.left, window.innerWidth - 328)}px;`;
		}
		const parsed = parseIso(date) ?? today;
		viewYear = parsed.getFullYear();
		viewMonth = parsed.getMonth();
		draftDate = date || todayIso;
		draftStart = startTime;
		draftEnd = endTime;
		open = true;
	}

	function shiftMonth(delta: number) {
		const next = new Date(viewYear, viewMonth + delta, 1);
		viewYear = next.getFullYear();
		viewMonth = next.getMonth();
	}

	function selectToday() {
		viewYear = today.getFullYear();
		viewMonth = today.getMonth();
		draftDate = todayIso;
	}

	function apply() {
		date = draftDate;
		startTime = draftStart;
		endTime = draftEnd;
		open = false;
		onapply?.({ date, startTime, endTime });
	}

	function handleWindowClick(e: MouseEvent) {
		if (open && rootEl && !rootEl.contains(e.target as Node)) open = false;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') open = false;
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<div bind:this={rootEl} class="relative w-full {className}">
	{#if label}
		<span class="block font-headline text-[13px] font-bold text-on-surface mb-1.5">{label}</span>
	{/if}

	<button
		bind:this={triggerEl}
		type="button"
		aria-expanded={open}
		onclick={openPopover}
		class="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-md bg-surface-card text-[13px] font-medium shadow-xs cursor-pointer text-left transition-all {open
			? 'border border-primary ring-4 ring-primary/15 text-on-surface'
			: 'border border-outline-variant text-on-surface hover:border-outline'}"
	>
		<span class="flex items-center gap-2 min-w-0">
			<span
				class="material-symbols-outlined text-[18px] shrink-0 {open ? 'text-primary' : 'text-on-surface-muted'}"
				aria-hidden="true"
			>
				calendar_month
			</span>
			<span class="truncate tabular-nums {date ? 'text-on-surface' : 'text-on-surface-muted'}">
				{displayLabel}
			</span>
		</span>
		<span
			class="material-symbols-outlined text-[18px] shrink-0 {open ? 'text-primary' : 'text-on-surface-muted'}"
			aria-hidden="true"
		>
			{open ? 'expand_less' : 'expand_more'}
		</span>
	</button>

	{#if open}
		<div
			style={popoverStyle}
			class="fixed z-50 w-[320px] max-w-[calc(100vw-16px)] bg-surface-card rounded-md border border-outline-variant/80 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.12),0_4px_12px_-4px_rgba(15,23,42,0.06)] p-4"
		>
			<div class="flex items-center justify-between mb-3">
				<button
					type="button"
					aria-label="Bulan sebelumnya"
					onclick={() => shiftMonth(-1)}
					class="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors cursor-pointer"
				>
					<span class="material-symbols-outlined text-[18px]">chevron_left</span>
				</button>
				<p class="font-headline text-[14px] font-bold text-on-surface">
					{MONTHS[viewMonth]} {viewYear}
				</p>
				<button
					type="button"
					aria-label="Bulan berikutnya"
					onclick={() => shiftMonth(1)}
					class="w-8 h-8 rounded inline-flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors cursor-pointer"
				>
					<span class="material-symbols-outlined text-[18px]">chevron_right</span>
				</button>
			</div>

			<div class="grid grid-cols-7 gap-1 text-center mb-1">
				{#each WEEKDAYS as wd (wd)}
					<span class="py-1 text-[11px] font-semibold text-on-surface-muted">{wd}</span>
				{/each}
			</div>

			<div class="grid grid-cols-7 gap-1 text-center text-[13px] tabular-nums">
				{#each calendarCells as cell (cell.iso)}
					{#if cell.day === 0}
						<span aria-hidden="true"></span>
					{:else}
						{@const isSelected = cell.iso === draftDate}
						{@const isToday = cell.iso === todayIso}
						<button
							type="button"
							onclick={() => (draftDate = cell.iso)}
							class="h-8 w-full rounded flex items-center justify-center font-medium transition-colors cursor-pointer {isSelected
								? 'bg-primary text-on-primary font-semibold'
								: isToday
									? 'border border-primary text-primary hover:bg-primary-container'
									: 'text-on-surface hover:bg-surface-subtle'}"
						>
							{cell.day}
						</button>
					{/if}
				{/each}
			</div>

			{#if withTime}
				<div class="border-t border-outline-variant/60 mt-3.5 pt-3.5 grid grid-cols-2 gap-3">
					<label class="flex flex-col gap-1">
						<span class="text-[11px] font-semibold text-on-surface-muted">Mulai (WIB)</span>
						<input
							type="time"
							bind:value={draftStart}
							class="w-full rounded border border-outline-variant bg-surface px-3 py-1.5 text-[13px] font-medium text-on-surface tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none"
						/>
					</label>
					<label class="flex flex-col gap-1">
						<span class="text-[11px] font-semibold text-on-surface-muted">Selesai (WIB)</span>
						<input
							type="time"
							bind:value={draftEnd}
							class="w-full rounded border border-outline-variant bg-surface px-3 py-1.5 text-[13px] font-medium text-on-surface tabular-nums focus:border-primary focus:bg-surface-card focus:outline-none"
						/>
					</label>
				</div>
			{/if}

			<div class="mt-4 pt-3 border-t border-outline-variant/60 flex items-center justify-between">
				<button
					type="button"
					onclick={selectToday}
					class="text-[13px] font-semibold text-primary hover:underline cursor-pointer"
				>
					Hari Ini
				</button>
				<div class="flex items-center gap-2">
					<button
						type="button"
						onclick={() => (open = false)}
						class="px-3 py-1.5 rounded text-[13px] font-semibold text-on-surface-muted hover:bg-surface-subtle transition-colors cursor-pointer"
					>
						Batal
					</button>
					<button
						type="button"
						onclick={apply}
						class="px-3.5 py-1.5 rounded bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-hover transition-colors shadow-xs cursor-pointer"
					>
						Terapkan
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
