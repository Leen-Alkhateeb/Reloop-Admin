<?php

use App\Http\Controllers\AdminFeatureController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\LogoutController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\CollectionPointController;
use App\Http\Controllers\PreferenceController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| RELOOP Admin Dashboard - web routes
|--------------------------------------------------------------------------
| Authentication + the admin pages. All data operations used by the pages
| go through the JSON API in routes/api.php (/api/admin/*).
*/

Route::get('/', fn () => redirect()->route('admin.dashboard'))->name('home');
Route::post('/preferences', [PreferenceController::class, 'update'])->name('preferences.update');

Route::middleware('guest')->group(function () {
    Route::get('/login', [LoginController::class, 'create'])->name('login');
    Route::post('/login', [LoginController::class, 'store'])->middleware('throttle:5,1');
});

Route::get('/email/verify', fn () => view('auth.verify-email'))
    ->middleware('auth')
    ->name('verification.notice');

Route::middleware(['auth', 'active'])->group(function () {
    Route::post('/logout', LogoutController::class)->name('logout');

    Route::middleware('verified')->group(function () {
        Route::get('/dashboard', fn () => redirect()->route('admin.dashboard'))->name('dashboard');

        Route::middleware('role:admin')->prefix('admin')->name('admin.')->group(function () {
            Route::get('/dashboard', [AdminFeatureController::class, 'dashboard'])->name('dashboard');
            Route::get('/users', [AdminFeatureController::class, 'users'])->name('users');
            Route::patch('/users/{user}/role', [AdminFeatureController::class, 'updateUserRole'])->name('users.role');
            Route::patch('/users/{user}/active', [AdminFeatureController::class, 'updateUserActive'])->name('users.active');
            Route::get('/inspections', [AdminFeatureController::class, 'inspections'])->name('inspections');
            Route::get('/inspections/{submission}', [AdminFeatureController::class, 'inspectionShow'])->name('inspections.show');
            Route::get('/inspection-images/{image}', [AdminFeatureController::class, 'inspectionImage'])->name('inspection-images.show');
            Route::patch('/inspections/{submission}/review', [AdminFeatureController::class, 'reviewInspection'])->name('inspections.review');
            Route::get('/orders', [AdminFeatureController::class, 'orders'])->name('orders');
            Route::get('/products', [AdminFeatureController::class, 'products'])->name('products');
            Route::patch('/products/{product}/status', [AdminFeatureController::class, 'productStatus'])->name('products.status');
            Route::get('/rewards', [AdminFeatureController::class, 'rewards'])->name('rewards');
            Route::post('/rewards', [AdminFeatureController::class, 'rewardStore'])->name('rewards.store');
            Route::get('/reports', [AdminFeatureController::class, 'reports'])->name('reports');
            Route::patch('/reports/{report}', [AdminFeatureController::class, 'reportUpdate'])->name('reports.update');
            Route::resource('/categories', CategoryController::class)->except(['show']);
            Route::resource('/hubs', CollectionPointController::class)->except(['show']);
        });
    });
});
