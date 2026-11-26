<!DOCTYPE html>
@php
    $currentTheme = auth()->user()?->profile?->theme ?? session('theme', 'light');
    $currentLocale = app()->getLocale();
@endphp
<html lang="{{ str_replace('_', '-', $currentLocale) }}" dir="{{ $currentLocale === 'ar' ? 'rtl' : 'ltr' }}" data-theme="{{ $currentTheme }}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'RELOOP') — RELOOP Admin</title>
    <link rel="icon" href="{{ asset('reloop-logo.svg') }}?v=3" type="image/svg+xml">
    <link rel="alternate icon" href="{{ asset('favicon.ico') }}?v=3" type="image/x-icon">

    @vite(['resources/css/app.css', 'resources/js/app.js'])

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Wix+Madefor+Display:wght@600;700&family=Instrument+Sans:wght@400;500;600;700&family=Source+Code+Pro:wght@500;600&display=swap" rel="stylesheet">
    <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" rel="stylesheet">

    <link rel="stylesheet" href="{{ asset('css/reloop.css') }}">
    @stack('head')
</head>
<body class="bg-surface text-gray-900 font-body antialiased">

<header class="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-zinc-200">
    <div class="max-w-7xl mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">

        <a href="{{ auth()->check() ? route('admin.dashboard') : route('login') }}" class="brand-lockup" aria-label="RELOOP Admin">
            <span class="brand-mark" aria-hidden="true"><span class="material-symbols-outlined">autorenew</span><i></i></span>
            <span class="brand-stack"><span class="brand-wordmark">RELOOP<span class="brand-star" aria-hidden="true">✦</span></span><span class="brand-tagline">ADMIN DASHBOARD</span></span>
        </a>

        <div class="flex items-center gap-2 shrink-0">
            @auth
                <div class="relative">
                    <button id="profile-menu-button" type="button" aria-expanded="false" aria-haspopup="menu"
                            class="profile-avatar grid h-10 w-10 place-items-center rounded-full bg-gray-900 text-sm font-bold text-lime-300 ring-2 ring-white ring-offset-1 ring-offset-zinc-200">
                        {{ strtoupper(substr(auth()->user()->name, 0, 1)) }}
                    </button>
                    <div id="profile-menu" role="menu" class="profile-menu absolute right-0 top-12 hidden w-64 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-2 shadow-2xl">
                        <div class="px-3 py-3"><p class="font-bold">{{ auth()->user()->name }}</p><p class="mt-1 text-xs text-zinc-500">{{ auth()->user()->email }}</p></div>
                        <div class="h-px bg-zinc-100"></div>
                        <a role="menuitem" href="{{ route('admin.dashboard') }}" class="profile-menu-item"><span class="material-symbols-outlined">admin_panel_settings</span><span>{{ __('ui.admin_dashboard') }}</span></a>
                        <div class="h-px bg-zinc-100"></div>
                        <form method="POST" action="{{ route('logout') }}">@csrf
                            <button role="menuitem" type="submit" class="profile-menu-item w-full text-left text-red-600"><span class="material-symbols-outlined">logout</span><span>{{ __('ui.logout') }}</span></button>
                        </form>
                    </div>
                </div>
            @endauth

            <form method="POST" action="{{ route('preferences.update') }}" class="inline-flex">@csrf
                <input type="hidden" name="locale" value="{{ $currentLocale === 'ar' ? 'en' : 'ar' }}">
                <button type="submit" class="rounded-full border border-zinc-200 px-2.5 py-1.5 text-xs font-bold" aria-label="{{ __('ui.language') }}">{{ $currentLocale === 'ar' ? 'EN' : 'عربي' }}</button>
            </form>
            <form method="POST" action="{{ route('preferences.update') }}" class="inline-flex">@csrf
                <input type="hidden" name="theme" value="{{ $currentTheme === 'dark' ? 'light' : 'dark' }}">
                <button type="submit" class="grid h-9 w-9 place-items-center rounded-full border border-zinc-200" aria-label="{{ __('ui.theme') }}">
                    <span class="material-symbols-outlined text-[18px]">{{ $currentTheme === 'dark' ? 'light_mode' : 'dark_mode' }}</span>
                </button>
            </form>
        </div>
    </div>
</header>

<main id="reloop-page-content">
    @yield('content')
</main>

<script>
    const validationErrorKeys = @json($errors->getBag('default')->keys());
    const normalizeFieldName = (name) => name
        .replace(/\[\]/g, '')
        .replace(/\[([^\]]+)\]/g, '.$1')
        .replace(/^\.+|\.+$/g, '');
    const formFields = document.querySelectorAll('input[name], select[name], textarea[name]');

    formFields.forEach((field) => {
        if (field instanceof HTMLInputElement && field.type === 'hidden') return;

        const name = normalizeFieldName(field.name);
        const hasError = validationErrorKeys.some((key) => (
            key === name || key.startsWith(`${name}.`) || name.startsWith(`${key}.`)
        ));

        if (hasError) field.setAttribute('aria-invalid', 'true');
    });

    document.addEventListener('invalid', (event) => {
        const field = event.target;
        if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
            if (field.type !== 'hidden') field.setAttribute('aria-invalid', 'true');
        }
    }, true);

    const clearResolvedFieldError = (event) => {
        const field = event.target;
        if (
            (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)
            && field.type !== 'hidden'
            && field.checkValidity()
        ) {
            field.removeAttribute('aria-invalid');
        }
    };

    document.addEventListener('input', clearResolvedFieldError, true);
    document.addEventListener('change', clearResolvedFieldError, true);

    const profileButton = document.getElementById('profile-menu-button');
    const profileMenu = document.getElementById('profile-menu');
    profileButton?.addEventListener('click', function (event) {
        event.stopPropagation();
        profileMenu.classList.toggle('hidden');
        profileButton.setAttribute('aria-expanded', profileMenu.classList.contains('hidden') ? 'false' : 'true');
    });
    document.addEventListener('click', function (event) {
        if (profileMenu && !profileMenu.contains(event.target)) profileMenu.classList.add('hidden');
    });
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape') profileMenu?.classList.add('hidden'); });
</script>
@stack('scripts')
</body>
</html>
