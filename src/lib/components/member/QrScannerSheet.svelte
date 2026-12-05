<script lang="ts">
	import QrScanner from 'qr-scanner';
	import { RangeSlider, Select, toast, type SelectOption } from '#lib/components/ui';

	interface Props {
		open?: boolean;
		meetingId?: number;
		onsuccess?: () => void;
	}

	let { open = $bindable(false), meetingId, onsuccess }: Props = $props();

	let videoEl: HTMLVideoElement | undefined = $state();
	let scanner: QrScanner | null = null;
	let cameras = $state<QrScanner.Camera[]>([]);
	let selectedCamera = $state('environment');
	let zoom = $state(1.0);
	let zoomSupported = $state(false);
	let statusText = $state('Mendeteksi QR Presensi');
	let errorText = $state<string | null>(null);
	let submitting = $state(false);
	let dragY = $state(0);
	let dragging = $state(false);
	let startY = 0;

	function onHandlePointerDown(e: PointerEvent) {
		dragging = true;
		startY = e.clientY;
		dragY = 0;
		(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
	}

	function onHandlePointerMove(e: PointerEvent) {
		if (!dragging) return;
		dragY = Math.max(0, e.clientY - startY);
	}

	function onHandlePointerUp() {
		if (!dragging) return;
		dragging = false;
		if (dragY > 90) open = false;
		dragY = 0;
	}

	const cameraOptions = $derived<SelectOption[]>(
		cameras.length > 0
			? cameras.map((c) => ({ value: c.id, label: c.label || 'Kamera' }))
			: [
					{ value: 'environment', label: 'Kamera Belakang' },
					{ value: 'user', label: 'Kamera Depan' }
				]
	);

	async function handleDecoded(raw: string) {
		if (submitting) return;
		submitting = true;
		statusText = 'Memverifikasi presensi...';

		try {
			const res = await fetch('/api/attendance/scan', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ payload: raw, meetingId, method: 'qr' })
			});
			const data = (await res.json()) as { message?: string; error?: string };

			if (res.ok) {
				toast.success(data.message ?? 'Presensi berhasil dicatat!');
				open = false;
				onsuccess?.();
			} else {
				toast.error(data.error ?? 'Kode QR tidak valid.');
				statusText = 'Mendeteksi QR Presensi';
			}
		} catch {
			toast.error('Gagal menghubungi server.');
			statusText = 'Mendeteksi QR Presensi';
		} finally {
			submitting = false;
		}
	}

	function detectZoomCapability() {
		const stream = videoEl?.srcObject as MediaStream | null;
		const track = stream?.getVideoTracks()[0];
		if (!track || typeof track.getCapabilities !== 'function') {
			zoomSupported = false;
			return;
		}
		const caps = track.getCapabilities() as MediaTrackCapabilities & { zoom?: unknown };
		zoomSupported = Boolean(caps.zoom);
	}

	$effect(() => {
		if (!zoomSupported || !videoEl) return;
		const stream = videoEl.srcObject as MediaStream | null;
		const track = stream?.getVideoTracks()[0];
		if (!track) return;
		void track
			.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] })
			.catch(() => {});
	});

	$effect(() => {
		if (!open || !videoEl) return;
		let active = true;
		errorText = null;
		statusText = 'Menyiapkan kamera...';

		const instance = new QrScanner(
			videoEl,
			(res) => {
				void handleDecoded(res.data);
			},
			{
				preferredCamera: selectedCamera,
				highlightScanRegion: false,
				highlightCodeOutline: false
			}
		);
		scanner = instance;

		void (async () => {
			try {
				await instance.start();
				if (!active) {
					instance.destroy();
					return;
				}
				statusText = 'Mendeteksi QR Presensi';
				cameras = await QrScanner.listCameras(true);
				detectZoomCapability();
			} catch {
				if (active) {
					errorText = 'Kamera tidak dapat diakses. Gunakan input kode manual.';
				}
			}
		})();

		return () => {
			active = false;
			instance.destroy();
			scanner = null;
		};
	});

	function switchCamera(camId: string) {
		selectedCamera = camId;
		if (scanner) {
			void scanner.setCamera(camId).then(detectZoomCapability).catch(() => {});
		}
	}
</script>

{#if open}
	<div class="fixed inset-0 z-50 bg-on-surface/55 backdrop-blur-[1px] flex flex-col justify-end pt-10">
		<div
			class="fixed inset-0"
			aria-hidden="true"
			onclick={() => (open = false)}
		></div>

		<div
			role="dialog"
			aria-modal="true"
			aria-label="Scan QR Presensi"
			style="transform: translateY({dragY}px);"
			class="relative z-10 flex-1 max-h-[90vh] w-full max-w-lg mx-auto rounded-t-xl bg-surface-card px-gutter-md pt-3 pb-gutter-lg shadow-[0_-12px_40px_-10px_rgba(11,28,48,0.35)] flex flex-col justify-between gap-gutter-md {dragging
				? ''
				: 'transition-transform duration-surface-enter ease-surface-enter'}"
		>
			<div class="flex items-center justify-between">
				<span class="w-9"></span>
				<div
					onpointerdown={onHandlePointerDown}
					onpointermove={onHandlePointerMove}
					onpointerup={onHandlePointerUp}
					onpointercancel={onHandlePointerUp}
					class="py-2 px-4 cursor-grab active:cursor-grabbing touch-none"
					aria-hidden="true"
				>
					<span class="block h-1.5 w-12 rounded-full bg-outline-variant/70"></span>
				</div>
				<button
					type="button"
					aria-label="Tutup scanner"
					onclick={() => (open = false)}
					class="w-9 h-9 rounded-DEFAULT inline-flex items-center justify-center text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface cursor-pointer"
				>
					<span class="material-symbols-outlined text-[20px]">close</span>
				</button>
			</div>

			<!-- Camera Viewfinder -->
			<div class="relative flex-1 min-h-[260px] rounded-lg bg-camera-surface overflow-hidden flex items-center justify-center">
				{#if errorText}
					<div class="px-6 text-center flex flex-col items-center gap-2 text-surface">
						<span class="material-symbols-outlined text-[36px] text-warning-container">
							videocam_off
						</span>
						<p class="font-body text-body-sm">{errorText}</p>
					</div>
				{:else}
					<video
						bind:this={videoEl}
						playsinline
						muted
						class="absolute inset-0 w-full h-full object-cover"
					></video>

					<div class="relative w-56 h-56 flex items-center justify-center pointer-events-none">
						<div class="w-full h-full rounded-xl border border-surface/35 flex items-center justify-center">
							<div class="inset-x-4 h-0.5 w-44 bg-electric-blue/80 rounded-full"></div>
						</div>
						<span class="absolute -top-0.5 -left-0.5 h-7 w-7 rounded-tl-xl border-t-4 border-l-4 border-electric-blue"></span>
						<span class="absolute -top-0.5 -right-0.5 h-7 w-7 rounded-tr-xl border-t-4 border-r-4 border-electric-blue"></span>
						<span class="absolute -bottom-0.5 -left-0.5 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-electric-blue"></span>
						<span class="absolute -bottom-0.5 -right-0.5 h-7 w-7 rounded-br-xl border-b-4 border-r-4 border-electric-blue"></span>
					</div>
				{/if}
			</div>

			<!-- Controls -->
			<div class="flex flex-col gap-gutter-sm">
				<Select
					variant="boxed"
					icon="cameraswitch"
					options={cameraOptions}
					bind:value={selectedCamera}
					onchange={switchCamera}
				/>

				{#if zoomSupported}
					<RangeSlider bind:value={zoom} min={1} max={3} step={0.1} label="Zoom kamera" />
				{/if}

				<div class="flex flex-col items-center text-center gap-0.5 pt-1">
					<h2 class="font-title text-title-md text-on-surface">{statusText}</h2>
					<p class="font-body text-body-sm text-on-surface-muted">
						Pastikan seluruh QR Code berada di dalam bingkai
					</p>
				</div>
			</div>
		</div>
	</div>
{/if}
