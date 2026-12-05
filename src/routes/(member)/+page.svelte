<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { slide } from 'svelte/transition';
	import QrScannerSheet from '#lib/components/member/QrScannerSheet.svelte';
	import { ConfirmModal, FilterPills, StatusBadge, toast, type FilterPillItem } from '#lib/components/ui';
	import type { PageData } from './$types';

	type Meeting = PageData['meetings'][number];
	type Task = Meeting['tasks'][number];

	let { data }: { data: PageData } = $props();

	const GREETINGS = [
		{ text: 'Semoga harimu menyenangkan!', dir: 'ltr' as const },
		{ text: 'Have a nice day!', dir: 'ltr' as const }
	];

	let greetingIdx = $state(0);
	$effect(() => {
		const timer = setInterval(() => {
			greetingIdx = (greetingIdx + 1) % GREETINGS.length;
		}, 3000);
		return () => clearInterval(timer);
	});

	let filterTab = $state<'active' | 'upcoming' | 'all'>('all');
	$effect(() => {
		if (data.meetings.some((m) => m.status === 'active') && filterTab === 'all') {
			// Keep user selection once changed; initial default prefers active if present
		}
	});

	const filterItems = $derived<FilterPillItem[]>([
		{ value: 'active', label: 'Pertemuan Aktif' },
		{ value: 'upcoming', label: 'Mendatang' },
		{ value: 'all', label: `Semua (${data.meetings.length})` }
	]);

	const visibleMeetings = $derived.by(() => {
		if (filterTab === 'active') return data.meetings.filter((m) => m.status === 'active');
		if (filterTab === 'upcoming') return data.meetings.filter((m) => m.status === 'upcoming');
		return data.meetings;
	});

	// Attendance state
	let manualCode = $state('');
	let submittingCode = $state(false);
	let qrOpen = $state(false);

	// Logout modal state
	let logoutOpen = $state(false);
	let logoutFormEl: HTMLFormElement | undefined = $state();

	// Local URL drafts & open status menu per task
	let urlDrafts = $state<Record<number, string>>({});
	let savingUrlTaskId = $state<number | null>(null);
	let openStatusTaskId = $state<number | null>(null);
	let statusMenuForms = $state<Record<number, HTMLFormElement | undefined>>({});

	// Clear URL confirmation modal state
	let clearUrlTask = $state<Task | null>(null);
	let clearUrlOpen = $state(false);
	let clearingUrl = $state(false);
	let clearUrlFormEl: HTMLFormElement | undefined = $state();

	function getUrlValue(task: Task): string {
		return urlDrafts[task.id] ?? task.submissionUrl;
	}

	const TASK_STATUS_OPTIONS = [
		{ value: 'pending', label: 'Belum', dotClass: 'bg-outline' },
		{ value: 'on_progress', label: 'On-Progress', dotClass: 'bg-warning' },
		{ value: 'completed', label: 'Selesai', dotClass: 'bg-success' }
	] as const;

	function selectTaskStatus(task: Task, nextStatus: 'pending' | 'on_progress' | 'completed') {
		openStatusTaskId = null;
		if (nextStatus === task.status) return;
		if (task.requiresUrl && nextStatus === 'completed') {
			toast.error('Tugas dengan link bukti hanya dapat diselesaikan oleh Koordinator.');
			return;
		}
		const formEl = statusMenuForms[task.id];
		if (!formEl) return;
		const statusInput = formEl.querySelector<HTMLInputElement>('input[name="status"]');
		if (statusInput) statusInput.value = nextStatus;
		formEl.requestSubmit();
	}

	async function submitManualCode(e: SubmitEvent) {
		e.preventDefault();
		const trimmed = manualCode.trim();
		if (!trimmed || !data.activeAttendanceMeeting || submittingCode) return;
		submittingCode = true;

		try {
			const res = await fetch('/api/attendance/scan', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					payload: trimmed,
					meetingId: data.activeAttendanceMeeting.id,
					method: 'manual'
				})
			});
			const payload = (await res.json()) as { message?: string; error?: string };
			if (res.ok) {
				toast.success(payload.message ?? 'Presensi berhasil dicatat!');
				manualCode = '';
				await invalidateAll();
			} else {
				toast.error(payload.error ?? 'Kode presensi tidak valid.');
			}
		} catch {
			toast.error('Gagal menghubungi server.');
		} finally {
			submittingCode = false;
		}
	}
</script>

<svelte:head>
	<title>Portal Peserta — Study Club UKM IK</title>
</svelte:head>

<svelte:window
	onclick={() => {
		if (openStatusTaskId !== null) openStatusTaskId = null;
	}}
/>

<div class="min-h-screen lg:h-screen lg:overflow-hidden bg-surface flex flex-col">
	<!-- Mobile Sticky Header -->
	<header
		class="lg:hidden sticky top-0 z-20 bg-surface/85 backdrop-blur-md border-b border-outline-variant/50 px-gutter-md py-2.5"
	>
		<div class="flex items-center justify-between gap-gutter-sm">
			<div class="flex flex-col min-w-0">
				<h1 class="font-title text-title-md text-on-surface leading-tight truncate">
					Halo, {data.user.fullName}
				</h1>
				<span class="font-body text-body-sm text-on-surface-muted leading-tight">
					Have a nice day!
				</span>
			</div>

			<button
				type="button"
				aria-label="Keluar dari portal"
				onclick={() => (logoutOpen = true)}
				class="inline-flex shrink-0 items-center justify-center rounded-DEFAULT p-2 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors cursor-pointer"
			>
				<span class="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
			</button>
		</div>
	</header>

	<main
		class="flex-1 min-h-0 w-full max-w-[1200px] mx-auto px-gutter-md lg:px-gutter-lg py-gutter-md lg:py-gutter-lg flex flex-col"
	>
		<div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-10 items-stretch">
			<!-- Desktop Left 1/3 Column -->
			<aside aria-label="Sapaan Pengguna" class="hidden lg:flex lg:col-span-4 lg:h-full flex-col py-2">
				<div class="my-auto flex flex-col gap-5">
					<div class="flex flex-col gap-3">
						<h1
							class="font-headline text-[2.5rem] leading-tight font-bold tracking-tight text-on-surface text-balance"
						>
							Halo, <br />{data.user.fullName}
						</h1>
						<p class="min-h-8 flex items-center">
							<span
								class="inline-block font-body text-body-md text-on-surface-muted transition-opacity duration-300"
								dir={GREETINGS[greetingIdx].dir}
							>
								{GREETINGS[greetingIdx].text}
							</span>
						</p>
					</div>

					<div class="pt-1">
						<button
							type="button"
							aria-label="Keluar dari portal"
							onclick={() => (logoutOpen = true)}
							class="inline-flex items-center gap-2 rounded-DEFAULT border border-outline-variant/60 bg-surface-card/60 px-3.5 py-2 font-label text-label-sm text-on-surface-muted transition-colors duration-state-change hover:bg-surface-subtle hover:text-on-surface cursor-pointer"
						>
							<span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
							<span>Keluar</span>
						</button>
					</div>
				</div>

				{#if data.activeAttendanceMeeting && !data.activeAttendanceMeeting.checkedIn}
					<div transition:slide={{ duration: 220 }} class="flex flex-col gap-2 mb-5">
						<div class="flex items-center gap-2">
							<span class="relative flex h-2 w-2 shrink-0" aria-hidden="true">
								<span
									class="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"
								></span>
								<span class="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
							</span>
							<span class="font-label text-label-sm font-semibold text-on-surface">
								Presensi Pertemuan {data.activeAttendanceMeeting.meetingNumber} Dibuka
							</span>
						</div>
						<form onsubmit={submitManualCode} class="flex items-center gap-2" novalidate>
							<input
								type="text"
								bind:value={manualCode}
								placeholder="SC-1234"
								aria-label="Kode presensi"
								class="flex-1 min-w-0 rounded-DEFAULT border border-outline-variant/70 bg-surface-card/70 px-3 py-2 font-mono text-body-sm text-on-surface placeholder:text-on-surface-muted/60 uppercase tracking-wider focus:border-primary focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-primary/15"
							/>
							<button
								type="submit"
								disabled={submittingCode}
								class="shrink-0 inline-flex items-center justify-center rounded-DEFAULT bg-primary px-3.5 py-2 font-label text-label-sm text-on-primary hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50"
							>
								{submittingCode ? '...' : 'Kirim'}
							</button>
						</form>
					</div>
				{/if}

				<span class="font-mono text-mono-sm text-primary tracking-wide">
					- Learn Together /w UKM IK -
				</span>
			</aside>

			<!-- Right 2/3 Column: Attendance Banner + Meeting Cards -->
			<section
				aria-label="Daftar Pertemuan"
				class="lg:col-span-8 min-h-0 lg:h-full lg:overflow-y-auto custom-scroll lg:pr-2 pb-8 lg:pb-24 flex flex-col gap-gutter-md"
			>
				<!-- Mobile Active Attendance Banner -->
				{#if data.activeAttendanceMeeting && !data.activeAttendanceMeeting.checkedIn}
					<div transition:slide={{ duration: 220 }} class="lg:hidden">
						<section
							aria-label="Presensi Aktif"
							class="rounded-lg bg-primary p-gutter-md text-on-primary flex flex-col gap-gutter-md shadow-sm"
						>
							<div class="flex items-center gap-2">
								<span class="relative flex h-2 w-2 shrink-0" aria-hidden="true">
									<span
										class="animate-ping absolute inline-flex h-full w-full rounded-full bg-success-container opacity-75"
									></span>
									<span class="relative inline-flex rounded-full h-2 w-2 bg-success-container"></span>
								</span>
								<h2 class="font-title text-title-md text-on-primary">
									Presensi Pertemuan {data.activeAttendanceMeeting.meetingNumber} Dibuka!
								</h2>
							</div>

							<div class="flex flex-col sm:flex-row items-stretch gap-2">
								<button
									type="button"
									onclick={() => (qrOpen = true)}
									class="sm:w-auto inline-flex items-center justify-center gap-2 rounded-DEFAULT bg-surface-card px-4 py-2.5 font-label text-label-lg text-primary transition-colors hover:bg-surface-subtle cursor-pointer shrink-0"
								>
									<span class="material-symbols-outlined text-[20px]" aria-hidden="true">
										qr_code_scanner
									</span>
									<span>Scan QR Presensi</span>
								</button>

								<form onsubmit={submitManualCode} class="flex-1 flex items-center gap-2" novalidate>
									<input
										type="text"
										bind:value={manualCode}
										placeholder="Atau kode (mis. SC-1234)"
										aria-label="Kode presensi"
										class="flex-1 min-w-0 rounded-DEFAULT border border-pure-white/20 bg-surface-card px-3 py-2.5 font-mono text-body-sm text-on-surface placeholder:text-on-surface-muted placeholder:normal-case placeholder:tracking-normal uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-on-primary"
									/>
									<button
										type="submit"
										disabled={submittingCode}
										class="shrink-0 inline-flex items-center justify-center rounded-DEFAULT border border-pure-white/40 bg-primary-hover px-4 py-2.5 font-label text-label-sm text-on-primary hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
									>
										{submittingCode ? '...' : 'Kirim'}
									</button>
								</form>
							</div>
						</section>
					</div>
				{/if}

				<!-- Mobile Filter Pills (Fixed position, never shifts with cards) -->
				<div class="lg:hidden shrink-0">
					<FilterPills
						items={filterItems}
						bind:value={filterTab}
						class="flex-nowrap! overflow-x-auto pb-0.5 [&_button]:shrink-0"
					/>
				</div>

				<div class="flex flex-col gap-gutter-md {visibleMeetings.length === 1 ? 'lg:my-auto' : ''}">

				<!-- Meeting Cards -->
				{#if visibleMeetings.length === 0}
					<div
						class="rounded-lg border border-outline-variant/45 bg-surface p-8 text-center flex flex-col items-center gap-1"
					>
						<p class="font-title text-title-md text-on-surface">Tidak ada pertemuan</p>
						<p class="font-body text-body-sm text-on-surface-muted">
							Pilih tab "Semua" untuk melihat seluruh pertemuan.
						</p>
					</div>
				{:else}
					{#each visibleMeetings as meeting (meeting.id)}
						<article
							class="rounded-lg border border-outline-variant/60 bg-surface-card/75 p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
						>
								<header class="flex flex-col gap-gutter-sm">
									<div class="flex flex-wrap items-center justify-between gap-gutter-sm">
										{#if meeting.status === 'active'}
											<StatusBadge variant="success" dot>
												Pertemuan {meeting.meetingNumber} • Sedang Berlangsung
											</StatusBadge>
										{:else if meeting.status === 'completed'}
											<StatusBadge variant="primary">
												Pertemuan {meeting.meetingNumber} • Selesai
											</StatusBadge>
										{:else}
											<StatusBadge variant="neutral">
												Pertemuan {meeting.meetingNumber} • Mendatang
											</StatusBadge>
										{/if}

										{#if meeting.status !== 'upcoming'}
											{#if meeting.checkedIn}
												<StatusBadge variant="success" icon="check_circle">Hadir</StatusBadge>
											{:else if meeting.isExcused}
												<StatusBadge variant="warning">Izin</StatusBadge>
											{:else if meeting.status === 'completed'}
												<StatusBadge variant="error">Tidak Hadir</StatusBadge>
											{/if}
										{/if}
									</div>

									<h2 class="font-title text-title-md text-on-surface text-balance">
										{meeting.title}
									</h2>

									{#if meeting.description}
										<p class="font-body text-body-sm text-on-surface-muted text-pretty">
											{meeting.description}
										</p>
									{/if}

									<div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
										<div class="inline-flex items-center gap-1.5 text-on-surface-muted">
											<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
												schedule
											</span>
											<span class="font-body text-body-sm">{meeting.scheduleText}</span>
										</div>

										{#if meeting.mode === 'online'}
											<StatusBadge variant="primary" icon="videocam">Online</StatusBadge>
										{:else}
											<StatusBadge variant="neutral" icon="location_on">
												{meeting.locationOrLink}
											</StatusBadge>
										{/if}
									</div>
								</header>

								{#if meeting.mode === 'online' && meeting.locationOrLink}
									<div
										class="rounded-DEFAULT border border-primary/20 bg-primary-container/50 p-3.5 flex items-center justify-between gap-gutter-md"
									>
										<div class="flex items-center gap-3 min-w-0">
											<span
												class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-DEFAULT bg-surface-card text-primary border border-primary/15"
												aria-hidden="true"
											>
												<span class="material-symbols-outlined text-[20px]">video_call</span>
											</span>
											<div class="flex flex-col min-w-0">
												<span class="font-label text-label-sm text-on-primary-container">
													Link Meeting Online
												</span>
												<span class="font-mono text-mono-sm text-on-surface-muted truncate">
													{meeting.locationOrLink}
												</span>
											</div>
										</div>
										<a
											href={meeting.locationOrLink}
											target="_blank"
											rel="noopener noreferrer"
											class="shrink-0 inline-flex items-center gap-1.5 rounded-DEFAULT bg-primary px-4 py-2 font-label text-label-sm text-on-primary hover:bg-primary-hover transition-colors"
										>
											<span>Join</span>
											<span class="material-symbols-outlined text-[15px]" aria-hidden="true">
												open_in_new
											</span>
										</a>
									</div>
								{/if}

								{#if meeting.pdfStoragePath}
									<div class="grid grid-cols-2 gap-gutter-sm">
										<a
											href="/api/files/{meeting.id}"
											target="_blank"
											rel="noopener noreferrer"
											class="inline-flex items-center justify-center gap-1.5 rounded-DEFAULT border border-primary bg-surface-card/70 px-4 py-2 font-label text-label-sm text-primary hover:bg-primary-container transition-colors"
										>
											<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
												picture_as_pdf
											</span>
											<span>Lihat Slide PDF</span>
										</a>
										<a
											href="/api/files/{meeting.id}?download=1"
											class="inline-flex items-center justify-center gap-1.5 rounded-DEFAULT border border-outline-variant/60 px-4 py-2 font-label text-label-sm text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
										>
											<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
												download
											</span>
											<span>Download PDF</span>
										</a>
									</div>
								{/if}

								{#if !meeting.isUnlocked}
									<div
										class="pt-gutter-md border-t border-outline-variant/50 flex items-center justify-between gap-gutter-md"
									>
										<div class="flex flex-col gap-0.5 min-w-0">
											<h3 class="font-label text-label-lg text-on-surface-muted">
												Task Pertemuan {meeting.meetingNumber}
											</h3>
											<p class="font-body text-body-sm text-on-surface-muted text-pretty">
												Task akan terbuka saat Pertemuan {meeting.meetingNumber} dimulai
											</p>
										</div>
										<span
											class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface-muted border border-outline-variant/60"
											aria-label="Task terkunci"
										>
											<span class="material-symbols-outlined text-[18px]" aria-hidden="true">lock</span>
										</span>
									</div>
								{:else if meeting.tasks.length > 0}
									<div class="pt-gutter-md border-t border-outline-variant/50 flex flex-col gap-gutter-sm">
										<h3 class="font-label text-label-lg text-on-surface">
											Task Pertemuan {meeting.meetingNumber}
										</h3>

										{#each meeting.tasks as task (task.id)}
											{@const isCompleted = task.status === 'completed'}
											{@const isProgress = task.status === 'on_progress'}
											<div
												class="rounded-DEFAULT bg-surface p-3 sm:p-3.5 border border-outline-variant/50 flex flex-col gap-2.5"
											>
												<div class="flex items-start justify-between gap-2.5">
													<div class="flex items-start gap-2 min-w-0 flex-1">
														<span
															class="material-symbols-outlined text-[18px] shrink-0 mt-0.5 {isCompleted
																? 'text-on-success-container'
																: isProgress
																	? 'text-on-warning-container'
																	: 'text-outline'}"
															style={isCompleted
																? "font-variation-settings: 'FILL' 1;"
																: undefined}
															aria-hidden="true"
														>
															{isCompleted
																? 'check_circle'
																: isProgress
																	? 'pending'
																	: 'radio_button_unchecked'}
														</span>
														<div class="min-w-0 flex flex-col gap-0.5">
															<span class="font-body text-body-sm text-on-surface leading-snug">
																{task.title}
															</span>
															{#if task.requiresUrl}
																{#if task.isApproved}
																	<span class="inline-flex items-center gap-1 font-label text-[11px] text-success">
																		<span class="material-symbols-outlined text-[13px]" aria-hidden="true">
																			verified
																		</span>
																		<span>Disetujui</span>
																	</span>
																{:else if task.submissionUrl}
																	<span class="font-label text-[11px] text-on-surface-muted">
																		Menunggu Persetujuan
																	</span>
																{/if}
															{/if}
														</div>
													</div>

													<div class="relative shrink-0">
														<form
															bind:this={statusMenuForms[task.id]}
															method="POST"
															action="?/updateTask"
															use:enhance={() => {
																return async ({ result, update }) => {
																	await update({ reset: false });
																	if (result.type === 'success') {
																		toast.success('Status task diperbarui.');
																	} else if (result.type === 'failure') {
																		toast.error(
																			(result.data as { message?: string } | undefined)?.message ??
																				'Gagal memperbarui task.'
																		);
																	}
																};
															}}
															class="hidden"
														>
															<input type="hidden" name="taskId" value={task.id} />
															<input type="hidden" name="status" value={task.status} />
															<input
																type="hidden"
																name="submissionUrl"
																value={getUrlValue(task)}
															/>
														</form>

														{#if task.requiresUrl && isCompleted}
															<span
																class="inline-flex items-center gap-1 rounded-full bg-success-container px-2.5 py-1 font-label text-label-sm text-on-success-container"
															>
																<span>Selesai</span>
															</span>
														{:else}
															<button
																type="button"
																aria-expanded={openStatusTaskId === task.id}
																aria-haspopup="listbox"
																onclick={(e) => {
																	e.stopPropagation();
																	openStatusTaskId =
																		openStatusTaskId === task.id ? null : task.id;
																}}
																class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label text-label-sm transition-colors cursor-pointer {isCompleted
																	? 'bg-success-container text-on-success-container'
																	: isProgress
																		? 'bg-warning-container text-on-warning-container'
																		: 'bg-surface-card border border-outline-variant text-on-surface-muted hover:text-on-surface'}"
															>
																<span>
																	{isCompleted
																		? 'Selesai'
																		: isProgress
																			? 'On-Progress'
																			: 'Belum'}
																</span>
																<span class="material-symbols-outlined text-[14px]" aria-hidden="true">
																	expand_more
																</span>
															</button>

															{#if openStatusTaskId === task.id}
																<div
																	role="listbox"
																	aria-label="Pilih status task"
																	onclick={(e) => e.stopPropagation()}
																	onkeydown={(e) => {
																		if (e.key === 'Escape') openStatusTaskId = null;
																	}}
																	tabindex="-1"
																	class="absolute right-0 z-30 mt-1.5 w-36 bg-surface-card rounded-md border border-outline-variant/80 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12)] p-1 flex flex-col gap-0.5"
																>
																	{#each TASK_STATUS_OPTIONS.filter((o) => !task.requiresUrl || o.value !== 'completed') as opt (opt.value)}
																		<button
																			type="button"
																			role="option"
																			aria-selected={task.status === opt.value}
																			onclick={() => selectTaskStatus(task, opt.value)}
																			class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded font-label text-label-sm text-left cursor-pointer transition-colors {task.status ===
																			opt.value
																				? 'bg-primary-container text-primary'
																				: 'text-on-surface hover:bg-surface'}"
																		>
																			<span class="w-2 h-2 rounded-full shrink-0 {opt.dotClass}"></span>
																			<span>{opt.label}</span>
																		</button>
																	{/each}
																</div>
															{/if}
														{/if}
													</div>
												</div>

												{#if task.requiresUrl}
													{@const currentUrl = getUrlValue(task).trim()}
													{@const isSaved = Boolean(task.submissionUrl && currentUrl === task.submissionUrl)}
													{@const isSaving = savingUrlTaskId === task.id}
													<form
														method="POST"
														action="?/updateTask"
														use:enhance={() => {
															savingUrlTaskId = task.id;
															return async ({ result, update }) => {
																await update({ reset: false });
																savingUrlTaskId = null;
																if (result.type === 'success') {
																	delete urlDrafts[task.id];
																	toast.success('Link bukti tersimpan.');
																} else if (result.type === 'failure') {
																	toast.error(
																		(result.data as { message?: string } | undefined)?.message ??
																			'Gagal menyimpan link.'
																	);
																}
															};
														}}
														class="flex items-center gap-gutter-sm"
														novalidate
													>
														<input type="hidden" name="taskId" value={task.id} />
														<input
															type="hidden"
															name="status"
															value={task.status === 'pending' ? 'on_progress' : task.status}
														/>
														<div class="relative flex-1 min-w-0 flex items-center">
															<input
																type="url"
																name="submissionUrl"
																readonly={isSaved}
																value={getUrlValue(task)}
																oninput={(e) => {
																	urlDrafts[task.id] = (e.currentTarget as HTMLInputElement).value;
																}}
																placeholder={task.urlPlaceholder ?? 'Tempel link repo GitHub / hasil...'}
																aria-label="Link bukti {task.title}"
																class="w-full rounded-DEFAULT border pl-3 py-2 font-mono text-mono-sm placeholder:font-body placeholder:text-body-sm placeholder:text-on-surface-muted/70 transition-colors {isSaved
																	? 'border-outline-variant/50 bg-surface text-on-surface-muted pr-9 focus:outline-none cursor-default'
																	: 'border-outline-variant bg-surface-card/70 text-on-surface pr-3 focus:border-primary focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-primary/15'}"
															/>
															{#if isSaved && task.submissionUrl}
																<a
																	href={task.submissionUrl}
																	target="_blank"
																	rel="noopener noreferrer"
																	title="Buka link tersimpan"
																	aria-label="Buka link tersimpan"
																	class="absolute right-1.5 p-1 rounded text-on-surface-muted hover:text-primary hover:bg-surface-subtle transition-colors"
																>
																	<span class="material-symbols-outlined text-[16px]" aria-hidden="true">
																		open_in_new
																	</span>
																</a>
															{/if}
														</div>
														{#if isSaved}
															<button
																type="button"
																onclick={() => {
																	clearUrlTask = task;
																	clearUrlOpen = true;
																}}
																class="shrink-0 inline-flex items-center justify-center rounded-DEFAULT border border-outline-variant bg-surface-card/70 px-3.5 py-2 font-label text-label-sm text-on-surface-muted hover:text-error hover:border-error/40 hover:bg-error-container/40 transition-colors cursor-pointer"
															>
																Batalkan
															</button>
														{:else}
															<button
																type="submit"
																disabled={isSaving}
																class="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-DEFAULT bg-primary px-3.5 py-2 font-label text-label-sm text-on-primary hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-60"
															>
																{#if isSaving}
																	<span
																		class="material-symbols-outlined text-[16px] animate-spin"
																		aria-hidden="true"
																	>
																		progress_activity
																	</span>
																	<span>Menyimpan</span>
																{:else}
																	<span>Simpan</span>
																{/if}
															</button>
														{/if}
													</form>
												{/if}
											</div>
										{/each}
									</div>
								{/if}
							</article>
					{/each}
				{/if}
				</div>
			</section>
		</div>
	</main>

	<!-- Desktop Floating Filter Dock (Centered under 2/3 Meeting Area) -->
	<div class="hidden lg:block fixed bottom-6 inset-x-0 z-30 pointer-events-none">
		<div class="max-w-[1200px] mx-auto px-gutter-lg">
			<div class="grid grid-cols-12 gap-10">
				<div class="col-span-4" aria-hidden="true"></div>
				<div class="col-span-8 flex justify-center">
					<nav
						aria-label="Filter Pertemuan"
						class="pointer-events-auto rounded-full border border-white/45 bg-surface-card/25 backdrop-blur-xl p-1.5 shadow-[0_12px_32px_-8px_rgba(11,28,48,0.12)] flex items-center gap-1"
					>
						{#each filterItems as item (item.value)}
							{@const active = filterTab === item.value}
							<button
								type="button"
								aria-pressed={active}
								onclick={() => (filterTab = item.value as typeof filterTab)}
								class="shrink-0 inline-flex items-center justify-center rounded-full px-4 py-2 font-label text-label-sm transition-colors duration-state-change cursor-pointer {active
									? 'bg-primary text-on-primary shadow-xs'
									: 'text-on-surface-muted hover:bg-surface-card/45 hover:text-on-surface'}"
							>
								{item.label}
							</button>
						{/each}
					</nav>
				</div>
			</div>
		</div>
	</div>
</div>

<QrScannerSheet
	bind:open={qrOpen}
	meetingId={data.activeAttendanceMeeting?.id}
	onsuccess={() => invalidateAll()}
/>

<form bind:this={logoutFormEl} method="POST" action="/logout" class="hidden"></form>

<ConfirmModal
	bind:open={logoutOpen}
	variant="destructive"
	icon="logout"
	title="Keluar dari Portal?"
	description="Sesi login kamu akan diakhiri. Kamu perlu memasukkan NIM dan password lagi untuk masuk."
	confirmLabel="Ya, Keluar"
	onconfirm={() => logoutFormEl?.requestSubmit()}
/>

<form
	bind:this={clearUrlFormEl}
	method="POST"
	action="?/updateTask"
	use:enhance={() => {
		clearingUrl = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			clearingUrl = false;
			clearUrlOpen = false;
			if (result.type === 'success') {
				if (clearUrlTask) delete urlDrafts[clearUrlTask.id];
				toast.success('Link bukti dibatalkan.');
			} else if (result.type === 'failure') {
				toast.error(
					(result.data as { message?: string } | undefined)?.message ?? 'Gagal membatalkan bukti.'
				);
			}
			clearUrlTask = null;
		};
	}}
	class="hidden"
>
	<input type="hidden" name="taskId" value={clearUrlTask?.id ?? ''} />
	<input
		type="hidden"
		name="status"
		value={clearUrlTask?.status === 'completed' ? 'on_progress' : (clearUrlTask?.status ?? 'pending')}
	/>
	<input type="hidden" name="submissionUrl" value="" />
</form>

<ConfirmModal
	bind:open={clearUrlOpen}
	variant="destructive"
	icon="link_off"
	title="Batalkan Link Bukti?"
	description="Link bukti untuk task &quot;{clearUrlTask?.title ?? ''}&quot; akan dihapus dari pengirimanmu."
	confirmLabel="Ya, Batalkan"
	loading={clearingUrl}
	onconfirm={() => clearUrlFormEl?.requestSubmit()}
	oncancel={() => (clearUrlTask = null)}
/>
