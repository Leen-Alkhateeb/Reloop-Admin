@extends('layouts.app')
@section('title',__('admin.unverified_title'))
@section('content')
<section class="max-w-md mx-auto px-4 py-16">
  <div class="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
    <h1 class="text-2xl font-bold">{{ __('admin.unverified_title') }}</h1>
    <p class="mt-3 text-sm text-zinc-600">{{ __('admin.unverified_text') }}</p>
    <form method="POST" action="{{ route('logout') }}" class="mt-6">@csrf
      <button class="w-full rounded-xl bg-gray-900 px-4 py-3 font-semibold text-white">{{ __('ui.logout') }}</button>
    </form>
  </div>
</section>
@endsection
