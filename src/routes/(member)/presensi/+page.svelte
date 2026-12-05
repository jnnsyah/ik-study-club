<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button, Card, Input, Select, StatusBadge, type SelectOption } from '#lib/components/ui';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let selectedMeetingId = $state('');
	let code = $state('');
	let submitting = $state(false);

	$effect(() => {
		if (!selectedMeetingId && data.openMeetings.length > 0) {
			selectedMeetingId = String(data.openMeetings[0].id);
		}
	});

	const meetingOptions = $derived<SelectOption[]>(
		data.openMeetings.map((m) => ({
			value: String(m.id),
			label: `Pertemuan ${m.meetingNumber}: ${m.title}`,
			dotClass: 'bg-success'
		}))
	);

	const result = $derived(
		form && 'success' in form && form.success
			? {
					ok: true as const,
					meetingTitle: String(form.meetingTitle ?? ''),
					message: String(form.message ?? '')
				}
			: form && 'message' in form && form.message
				? { ok: false as const, message: String(form.message) }
				: data.checkInResult
	);
</script>

<svelte:head>
	<title>Presensi — Study Club Portal</title>
</svelte:head>

<main class="min-h-screen bg-surface flex items-center justify-center px-gutter-md py-gutter-lg">
	<div class="w-full max-w-md flex flex-col gap-gutter-md">
		<Card variant="elevated" class="flex flex-col gap-gutter-md">
			{#if result}
				<div class="flex flex-col items-center text-center gap-3 py-2">
					<div
						class="w-14 h-14 rounded-full flex items-center justify-center {result.ok
							? 'bg-success-container text-success'
							: 'bg-error-container text-error'}"
					>
						<span class="material-symbols-outlined text-[30px]" aria-hidden="true">
							{result.ok ? 'check_circle' : 'error'}
						</span>
					</div>

					<div class="flex flex-col gap-1">
						<h1 class="font-headline text-headline-md text-on-surface">
							{result.ok ? 'Presensi Tercatat' : 'Presensi Gagal'}
						</h1>
						{#if result.ok && result.meetingTitle}
							<StatusBadge variant="success" dot class="mx-auto mt-1">
								{result.meetingTitle}
							</StatusBadge>
						{/if}
						<p class="font-body text-body-md text-on-surface-muted mt-1">{result.message}</p>
					</div>

					<a
						href={data.user?.role === 'admin' ? '/admin/presensi' : '/'}
						class="mt-2 inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 font-label text-label-lg text-on-primary shadow-sm hover:bg-primary-hover transition-colors"
					>
						{data.user?.role === 'admin' ? 'Kembali ke Panel Presensi' : 'Ke Dashboard'}
					</a>
				</div>
			{:else if data.openMeetings.length === 0}
				<div class="flex flex-col items-center text-center gap-3 py-4">
					<span class="material-symbols-outlined text-[36px] text-outline" aria-hidden="true">
						event_busy
					</span>
					<h1 class="font-headline text-title-md font-bold text-on-surface">
						Tidak Ada Sesi Presensi Aktif
					</h1>
					<p class="font-body text-body-sm text-on-surface-muted">
						Tunggu pengurus (PH) membuka sesi presensi untuk pertemuan hari ini.
					</p>
					<a
						href="/"
						class="mt-1 font-label text-label-sm text-primary hover:underline"
					>
						Kembali ke Dashboard
					</a>
				</div>
			{:else}
				<div class="flex flex-col gap-1">
					<h1 class="font-headline text-headline-md text-on-surface">Input Kode Presensi</h1>
					<p class="font-body text-body-sm text-on-surface-muted">
						Masukkan kode 4 digit yang tampil di layar proyektor.
					</p>
				</div>

				<form
					method="POST"
					action="?/submit"
					use:enhance={() => {
						submitting = true;
						return async ({ update }) => {
							await update();
							submitting = false;
						};
					}}
					class="flex flex-col gap-gutter-md"
				>
					<input type="hidden" name="meetingId" value={selectedMeetingId} />

					<Select
						variant="boxed"
						label="Pertemuan"
						options={meetingOptions}
						bind:value={selectedMeetingId}
					/>

					<Input
						id="manual-code"
						name="code"
						label="Kode Presensi"
						mono
						placeholder="Contoh: SC-4829"
						bind:value={code}
						required
					/>

					<Button type="submit" variant="primary" loading={submitting} class="w-full">
						Kirim Presensi
					</Button>
				</form>
			{/if}
		</Card>
	</div>
</main>
