<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, ConfirmModal, toast } from '#lib/components/ui';
	import type { PageData } from './$types';

	type Attendee = PageData['attendees'][number];
	type RecentLog = PageData['recentLogs'][number];

	let { data }: { data: PageData } = $props();

	let searchQuery = $state('');
	let isOpen = $state(false);
	let closedAt = $state<string | null>(null);
	let manualCode = $state('');
	let qrSvg = $state('');
	let secondsRemaining = $state(20);
	let attendees = $state<Attendee[]>([]);
	let recentLogs = $state<RecentLog[]>([]);

	let editingIzinUserId = $state<number | null>(null);
	let izinReasonDraft = $state('');
	let savingIzin = $state(false);

	let togglingSession = $state(false);
	let closeModalOpen = $state(false);
	let closeFormEl: HTMLFormElement | undefined = $state();

	$effect(() => {
		isOpen = data.session?.isOpen ?? false;
		closedAt = data.session?.closedAt ?? null;
		manualCode = data.session?.manualCode ?? '';
		qrSvg = data.qrSvg;
		secondsRemaining = data.secondsRemaining;
		attendees = data.attendees;
		recentLogs = data.recentLogs;
	});

	async function refreshLive() {
		if (!data.meeting) return;
		try {
			const res = await fetch(`/api/attendance/live?meeting=${data.meeting.id}`);
			if (!res.ok) return;
			const payload = (await res.json()) as {
				isOpen: boolean;
				closedAt: string | null;
				manualCode: string;
				qrSvg: string;
				secondsRemaining: number;
				attendees: Attendee[];
				recentLogs: RecentLog[];
			};
			isOpen = payload.isOpen;
			closedAt = payload.closedAt;
			manualCode = payload.manualCode;
			qrSvg = payload.qrSvg;
			secondsRemaining = payload.secondsRemaining;
			attendees = payload.attendees;
			recentLogs = payload.recentLogs;
		} catch {
			// Ignore transient network hiccup; next poll retries
		}
	}

	$effect(() => {
		if (!data.meeting || !isOpen) return;
		let ticks = 0;
		const timer = setInterval(() => {
			ticks += 1;
			if (secondsRemaining <= 1) {
				secondsRemaining = 20;
				void refreshLive();
			} else {
				secondsRemaining -= 1;
				if (ticks % 5 === 0) void refreshLive();
			}
		}, 1000);
		return () => clearInterval(timer);
	});

	const hadirCount = $derived(attendees.filter((a) => a.method !== null && !a.isExcused).length);
	const izinCount = $derived(attendees.filter((a) => a.isExcused).length);
	const belumCount = $derived(attendees.length - hadirCount - izinCount);

	const filteredAttendees = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return attendees;
		return attendees.filter(
			(a) =>
				a.fullName.toLowerCase().includes(q) ||
				a.nim.toLowerCase().includes(q) ||
				a.prodi.toLowerCase().includes(q)
		);
	});

	function getInitials(name: string): string {
		const parts = name.trim().split(/\s+/).filter(Boolean);
		if (parts.length === 0) return '?';
		if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
		return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
	}

	function formatTime(iso: string | null): string {
		if (!iso) return '';
		return new Date(iso).toLocaleTimeString('id-ID', {
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: false
		});
	}

	function formatMethod(method: string | null, code: string): string {
		if (method === 'qr') return 'QR';
		if (method === 'manual') return code;
		if (method === 'admin_override') return 'Admin';
		return '';
	}

	function openIzinInput(member: Attendee) {
		editingIzinUserId = member.id;
		izinReasonDraft = member.reason ?? '';
	}
</script>

<svelte:head>
	<title>Panel Presensi — Study Club Admin</title>
</svelte:head>

<div class="min-h-screen lg:h-screen lg:overflow-hidden bg-surface flex flex-col">
	<!-- Top Session Header Bar -->
	<header class="bg-surface/80 backdrop-blur-md border-b border-outline-variant/40 shrink-0">
		<div
			class="max-w-[1240px] mx-auto px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-gutter-md"
		>
			<div class="flex flex-wrap items-center gap-3 min-w-0">
				<a
					href="/admin/pertemuan"
					class="inline-flex items-center gap-1.5 rounded border border-outline-variant/60 bg-surface-card/55 px-3 py-1.5 font-label text-body-sm font-semibold text-on-surface hover:bg-surface-subtle transition-colors duration-state-change ease-state-change shrink-0"
				>
					<span>← Kembali</span>
				</a>

				<div class="hidden sm:block h-6 w-px bg-outline-variant/70 shrink-0" aria-hidden="true"></div>

				{#if isOpen}
					<span
						class="inline-flex items-center gap-2 rounded-full bg-success-container px-3 py-1 font-label text-label-sm text-on-success-container shrink-0"
					>
						<span class="w-2 h-2 rounded-full bg-success live-dot" aria-hidden="true"></span>
						<span>Sesi Presensi Aktif</span>
					</span>
				{:else}
					<span
						class="inline-flex items-center gap-2 rounded-full px-3 py-1 font-label text-label-sm shrink-0 {closedAt
							? 'bg-error-container text-on-error-container'
							: 'bg-surface border border-outline-variant text-on-surface-muted'}"
					>
						<span
							class="w-2 h-2 rounded-full {closedAt ? 'bg-error' : 'bg-outline'}"
							aria-hidden="true"
						></span>
						<span>{closedAt ? 'Sesi Ditutup' : 'Sesi Belum Dibuka'}</span>
					</span>
				{/if}

				<h1 class="font-headline text-title-md font-bold text-on-surface leading-snug truncate">
					{#if data.meeting}
						Pertemuan {data.meeting.meetingNumber}: {data.meeting.title}
					{:else}
						Panel Presensi
					{/if}
				</h1>
			</div>

			{#if data.session}
				<div class="flex flex-col items-end gap-1 shrink-0">
					{#if isOpen}
						<Button
							variant="destructive"
							icon="stop_circle"
							loading={togglingSession}
							onclick={() => (closeModalOpen = true)}
							class="rounded! px-3! py-1.5! text-body-sm!"
						>
							Tutup Sesi
						</Button>
					{:else}
						<form
							method="POST"
							action="?/toggleSession"
							use:enhance={() => {
								togglingSession = true;
								return async ({ result, update }) => {
									await update();
									togglingSession = false;
									if (result.type === 'success') {
										toast.success('Sesi presensi dibuka.');
										void refreshLive();
									}
								};
							}}
						>
							<input type="hidden" name="sessionId" value={data.session.id} />
							<input type="hidden" name="open" value="true" />
							<Button
								type="submit"
								variant="primary"
								icon="play_circle"
								loading={togglingSession}
								class="rounded! px-4! py-2!"
							>
								Buka Sesi Presensi
							</Button>
						</form>
					{/if}
				</div>
			{/if}
		</div>
	</header>

	{#if !data.meeting || !data.session}
		<main class="flex-1 flex items-center justify-center p-6">
			<div class="bg-surface-card rounded-md border border-outline-variant p-8 text-center">
				<p class="font-headline text-title-md font-bold text-on-surface">
					Belum ada pertemuan tersedia
				</p>
				<p class="font-body text-body-sm text-on-surface-muted mt-1">
					Buat pertemuan terlebih dahulu di halaman Kelola Pertemuan.
				</p>
			</div>
		</main>
	{:else}
		<!-- Main Split-Screen Workspace (42% / 58%) -->
		<main class="flex-1 min-h-0 w-full max-w-[1240px] mx-auto px-gutter-lg py-gutter-md flex flex-col">
			<div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
				<!-- Left Column (42% = 5/12): Dynamic QR Projector + 3 Recent Logs -->
				<div class="lg:col-span-5 flex flex-col lg:justify-center gap-3 min-h-0">
					<section
						aria-label="QR Code Presensi Dinamis"
						class="bg-surface rounded-md border border-outline-variant/45 p-gutter-md flex flex-col items-center text-center gap-3"
					>
						<!-- Clean QR Code Frame -->
						<div class="p-1">
							{#if isOpen && qrSvg}
								<div
									class="w-64 h-64 [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
									role="img"
									aria-label="QR Code Presensi Dinamis"
								>
									{@html qrSvg}
								</div>
							{:else}
								<div
									class="w-64 h-64 bg-surface rounded flex flex-col items-center justify-center gap-1.5 text-on-surface-muted"
								>
									<span class="material-symbols-outlined text-[32px]" aria-hidden="true">
										qr_code_2
									</span>
									<span class="font-label text-label-sm">
										{closedAt ? 'Sesi ditutup' : 'Sesi belum dibuka'}
									</span>
								</div>
							{/if}
						</div>

						<!-- Attendance Code Pill -->
						<div
							class="inline-flex items-center gap-2.5 rounded border border-primary/25 bg-primary-container px-4 py-1.5"
						>
							<span class="font-mono text-title-md font-bold tracking-wider text-primary select-all">
								{manualCode}
							</span>
						</div>

						<!-- Progress Bar & Countdown -->
						<div class="w-full flex flex-col gap-1.5">
							<div class="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
								<div
									class="h-full bg-primary rounded-full transition-all duration-500"
									style="width: {isOpen ? Math.round((secondsRemaining / 20) * 100) : 0}%;"
								></div>
							</div>
							<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
								{#if isOpen}
									Token dinamis diperbarui dalam
									<span class="font-semibold text-primary">{secondsRemaining}</span> detik
								{:else}
									Buka sesi untuk mengaktifkan rotasi token QR 20 detik
								{/if}
							</p>
						</div>

						<!-- Bottom Live Summary Strip (3 columns) -->
						<div class="w-full pt-2.5 border-t border-outline-variant/50 grid grid-cols-3 gap-2">
							<div class="rounded bg-success-container px-2 py-1.5 text-center">
								<p class="font-label text-label-sm font-bold text-on-success-container tabular-nums">
									{hadirCount} Hadir
								</p>
							</div>
							<div class="rounded bg-warning-container px-2 py-1.5 text-center">
								<p class="font-label text-label-sm font-bold text-on-warning-container tabular-nums">
									{izinCount} Izin
								</p>
							</div>
							<div class="rounded bg-surface border border-outline-variant/60 px-2 py-1.5 text-center">
								<p class="font-label text-label-sm font-bold text-on-surface-muted tabular-nums">
									{belumCount} {closedAt && !isOpen ? 'Alpha' : 'Belum Absen'}
								</p>
							</div>
						</div>
					</section>

					<!-- 3 Recent Successful Check-In Logs -->
					<section
						aria-label="Log Presensi Terbaru"
						class="bg-surface rounded-md border border-outline-variant/45 px-gutter-md py-3 flex flex-col gap-2"
					>
						<div class="flex items-center justify-between">
							<p class="font-label text-label-sm font-bold text-on-surface">Log Presensi Terbaru</p>
							<span class="font-mono text-mono-sm text-on-surface-muted">3 terakhir</span>
						</div>

						{#if recentLogs.length === 0}
							<p class="font-body text-body-sm text-on-surface-muted py-1">
								Belum ada peserta yang check-in.
							</p>
						{:else}
							<ul class="divide-y divide-outline-variant/40">
								{#each recentLogs as log (log.userId)}
									<li class="py-1.5 flex items-center justify-between gap-2">
										<span class="inline-flex items-center gap-2 min-w-0">
											<span class="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true"></span>
											<span class="font-label text-body-sm font-medium text-on-surface truncate">
												{log.fullName}
											</span>
										</span>
										<span class="font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0">
											{formatTime(log.checkedInAt)} • {formatMethod(log.method, manualCode)}
										</span>
									</li>
								{/each}
							</ul>
						{/if}
					</section>
				</div>

				<!-- Right Column (58% = 7/12): Unified Attendance List Card (Internal Scroll) -->
				<section
					aria-label="Daftar Presensi Peserta"
					class="lg:col-span-7 min-h-0 h-full bg-surface rounded-md border border-outline-variant/45 overflow-hidden flex flex-col"
				>
					<div
						class="px-gutter-lg py-gutter-md border-b border-outline-variant/40 flex flex-wrap items-center justify-between gap-gutter-md shrink-0"
					>
						<h2 class="font-headline text-title-md font-bold text-on-surface">
							Daftar Presensi Peserta ({attendees.length} CA)
						</h2>

						<div class="relative flex items-center w-60">
							<span
								class="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3 pointer-events-none"
								aria-hidden="true"
							>
								search
							</span>
							<input
								id="attendance-search"
								type="text"
								bind:value={searchQuery}
								placeholder="Cari nama atau NIM..."
								class="w-full rounded-full border border-outline-variant/70 bg-surface-card/55 pl-9 pr-3.5 py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-muted/70 focus:border-primary focus:bg-surface-card/85 focus:outline-none focus:ring-2 focus:ring-primary/15"
							/>
						</div>
					</div>

					<ul class="flex-1 min-h-0 overflow-y-auto custom-scroll divide-y divide-outline-variant/50">
						{#if filteredAttendees.length === 0}
							<li class="px-gutter-lg py-10 text-center font-body text-body-sm text-on-surface-muted">
								Tidak ada peserta yang cocok.
							</li>
						{:else}
							{#each filteredAttendees as member (member.id)}
								{@const isEditingIzin = editingIzinUserId === member.id}
								{@const isPresent = member.method !== null && !member.isExcused}
								{@const isIzin = member.isExcused}
								{@const isAlpha = !isPresent && !isIzin && !isOpen && closedAt !== null}

								{#if isEditingIzin}
									<li
										class="px-gutter-lg py-3.5 flex flex-col gap-2.5"
										style="background-color: #FFFBEB;"
									>
										<div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md">
											<div class="flex items-center gap-3 min-w-0">
												<div
													class="w-9 h-9 rounded-full bg-warning-container text-on-warning-container font-headline text-body-sm font-bold flex items-center justify-center shrink-0"
												>
													{getInitials(member.fullName)}
												</div>
												<div class="min-w-0">
													<p class="font-label text-label-lg text-on-surface leading-snug">
														{member.fullName}
													</p>
													<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
														{member.nim} • {member.prodi}
													</p>
												</div>
											</div>

											<span
												class="inline-flex items-center rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-sm text-on-warning-container shrink-0"
											>
												Input Alasan Izin
											</span>
										</div>

										<form
											method="POST"
											action="?/markExcused"
											use:enhance={() => {
												savingIzin = true;
												return async ({ result, update }) => {
													await update();
													savingIzin = false;
													if (result.type === 'success') {
														editingIzinUserId = null;
														toast.success(`Izin ${member.fullName} disimpan.`);
														void refreshLive();
													} else if (result.type === 'failure') {
														toast.error(
															(result.data as { message?: string } | undefined)?.message ??
																'Gagal menyimpan izin.'
														);
													}
												};
											}}
											class="pl-12 flex flex-wrap sm:flex-nowrap items-center gap-2"
										>
											<input type="hidden" name="sessionId" value={data.session.id} />
											<input type="hidden" name="userId" value={member.id} />
											<input
												type="text"
												name="reason"
												aria-label="Alasan izin {member.fullName}"
												placeholder="Sakit / izin ke luar kota..."
												bind:value={izinReasonDraft}
												class="flex-1 min-w-[200px] rounded border border-outline-variant bg-pure-white px-3 py-1.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
												required
											/>
											<button
												type="submit"
												disabled={savingIzin}
												class="rounded bg-primary px-3 py-1.5 font-label text-label-sm text-on-primary hover:bg-primary-hover transition-colors duration-state-change ease-state-change shrink-0 cursor-pointer disabled:opacity-50"
											>
												Simpan
											</button>
											<button
												type="button"
												onclick={() => (editingIzinUserId = null)}
												class="rounded px-2.5 py-1.5 font-label text-label-sm text-on-surface-muted hover:text-on-surface hover:bg-pure-white/70 transition-colors duration-state-change ease-state-change shrink-0 cursor-pointer"
											>
												Batal
											</button>
										</form>
									</li>
								{:else if isIzin}
									<li
										class="px-gutter-lg py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md"
									>
										<div class="flex items-center gap-3 min-w-0">
											<div
												class="w-9 h-9 rounded-full bg-warning-container text-on-warning-container font-headline text-body-sm font-bold flex items-center justify-center shrink-0"
											>
												{getInitials(member.fullName)}
											</div>
											<div class="min-w-0">
												<p class="font-label text-label-lg text-on-surface leading-snug truncate">
													{member.fullName}
												</p>
												<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
													{member.nim} • {member.prodi}
												</p>
												{#if member.reason}
													<p class="font-body text-label-sm italic text-on-warning-container mt-0.5">
														Alasan: {member.reason}
													</p>
												{/if}
											</div>
										</div>

										<div class="flex items-center gap-2 shrink-0">
											<span
												class="inline-flex items-center rounded-full bg-warning-container px-2.5 py-0.5 font-label text-label-sm text-on-warning-container"
											>
												Izin
											</span>
											<button
												type="button"
												onclick={() => openIzinInput(member)}
												class="font-label text-label-sm text-primary hover:underline px-1.5 py-1 cursor-pointer"
											>
												Ubah
											</button>
										</div>
									</li>
								{:else if isPresent}
									<li
										class="px-gutter-lg py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md"
									>
										<div class="flex items-center gap-3 min-w-0">
											<div
												class="w-9 h-9 rounded-full bg-surface-subtle text-on-surface font-headline text-body-sm font-bold flex items-center justify-center shrink-0"
											>
												{getInitials(member.fullName)}
											</div>
											<div class="min-w-0">
												<p class="font-label text-label-lg text-on-surface leading-snug truncate">
													{member.fullName}
												</p>
												<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
													{member.nim} • {member.prodi}
												</p>
											</div>
										</div>

										<div class="flex items-center gap-2 shrink-0">
											<span class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
												{formatTime(member.checkedInAt)} • {formatMethod(member.method, manualCode)}
											</span>
											<span
												class="inline-flex items-center rounded-full bg-success-container px-2.5 py-0.5 font-label text-label-sm text-on-success-container"
											>
												Hadir
											</span>
											{#if member.method === 'admin_override'}
												<form
													method="POST"
													action="?/removeAttendance"
													use:enhance={() => {
														return async ({ result, update }) => {
															await update();
															if (result.type === 'success') {
																toast.success(`Presensi ${member.fullName} dibatalkan.`);
																void refreshLive();
															}
														};
													}}
												>
													<input type="hidden" name="sessionId" value={data.session.id} />
													<input type="hidden" name="userId" value={member.id} />
													<button
														type="submit"
														class="font-label text-label-sm text-on-surface-muted hover:text-error hover:underline px-1 py-0.5 transition-colors cursor-pointer"
													>
														Batalkan
													</button>
												</form>
											{/if}
										</div>
									</li>
								{:else if isAlpha}
									<li
										class="px-gutter-lg py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md"
									>
										<div class="flex items-center gap-3 min-w-0">
											<div
												class="w-9 h-9 rounded-full bg-error-container text-on-error-container font-headline text-body-sm font-bold flex items-center justify-center shrink-0"
											>
												{getInitials(member.fullName)}
											</div>
											<div class="min-w-0">
												<p class="font-label text-label-lg text-on-surface leading-snug truncate">
													{member.fullName}
												</p>
												<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
													{member.nim} • {member.prodi}
												</p>
											</div>
										</div>

										<div class="flex items-center gap-2 shrink-0">
											<span
												class="inline-flex items-center rounded-full bg-error-container px-2.5 py-0.5 font-label text-label-sm text-on-error-container"
											>
												Tidak Izin (Alpha)
											</span>
										</div>
									</li>
								{:else}
									<li
										class="px-gutter-lg py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md"
									>
										<div class="flex items-center gap-3 min-w-0">
											<div
												class="w-9 h-9 rounded-full bg-surface-subtle text-on-surface font-headline text-body-sm font-bold flex items-center justify-center shrink-0"
											>
												{getInitials(member.fullName)}
											</div>
											<div class="min-w-0">
												<p class="font-label text-label-lg text-on-surface leading-snug truncate">
													{member.fullName}
												</p>
												<p class="font-mono text-mono-sm text-on-surface-muted tabular-nums">
													{member.nim} • {member.prodi}
												</p>
											</div>
										</div>

										<div class="flex items-center gap-2 shrink-0">
											<span
												class="inline-flex items-center rounded-full bg-surface border border-outline-variant/70 px-2.5 py-0.5 font-label text-label-sm text-on-surface-muted"
											>
												Belum Absen
											</span>
											<form
												method="POST"
												action="?/markPresent"
												use:enhance={() => {
													return async ({ result, update }) => {
														await update();
														if (result.type === 'success') {
															toast.success(`${member.fullName} ditandai hadir.`);
															void refreshLive();
														}
													};
												}}
											>
												<input type="hidden" name="sessionId" value={data.session.id} />
												<input type="hidden" name="userId" value={member.id} />
												<button
													type="submit"
													class="inline-flex items-center rounded-full bg-success-container px-2.5 py-1 font-label text-label-sm text-on-success-container hover:opacity-85 transition-opacity duration-state-change ease-state-change cursor-pointer"
												>
													+ Hadir
												</button>
											</form>
											<button
												type="button"
												onclick={() => openIzinInput(member)}
												class="inline-flex items-center rounded-full bg-warning-container/70 border border-warning/40 px-2.5 py-1 font-label text-label-sm text-on-warning-container hover:bg-warning-container transition-colors duration-state-change ease-state-change cursor-pointer"
											>
												Izin
											</button>
										</div>
									</li>
								{/if}
							{/each}
						{/if}
					</ul>
				</section>
			</div>
		</main>
	{/if}
</div>

{#if data.session}
	<form
		bind:this={closeFormEl}
		method="POST"
		action="?/toggleSession"
		use:enhance={() => {
			togglingSession = true;
			return async ({ result, update }) => {
				await update();
				togglingSession = false;
				closeModalOpen = false;
				if (result.type === 'success') {
					toast.success('Sesi presensi ditutup.');
					void refreshLive();
				}
			};
		}}
		class="hidden"
	>
		<input type="hidden" name="sessionId" value={data.session.id} />
		<input type="hidden" name="open" value="false" />
	</form>

	<ConfirmModal
		bind:open={closeModalOpen}
		variant="destructive"
		icon="stop_circle"
		title="Tutup Sesi Presensi?"
		description="Peserta yang belum melakukan presensi otomatis tercatat Tidak Izin (Alpha)."
		confirmLabel="Tutup Sesi"
		loading={togglingSession}
		onconfirm={() => closeFormEl?.requestSubmit()}
	/>
{/if}

<style>
	@keyframes livePulse {
		0%,
		100% {
			opacity: 1;
			transform: scale(1);
		}
		50% {
			opacity: 0.45;
			transform: scale(0.85);
		}
	}
	.live-dot {
		animation: livePulse 1.5s ease-in-out infinite;
	}
</style>
