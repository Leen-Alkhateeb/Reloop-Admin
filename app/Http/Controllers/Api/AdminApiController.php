<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;


abstract class AdminApiController extends Controller
{
    
    protected function searchTerm(Request $request): ?string
    {
        $term = trim((string) $request->string('q'));

        if ($term === '') {
            return null;
        }

        return $term;
    }

    /**
     * 2) عدد العناصر بالصفحة: بتقرأ ?per_page=... من الرابط
     * الافتراضي 15، وأقل شي 1، وأكتر شي 50.
     */
    protected function pageSize(Request $request): int
    {
        $size = (int) $request->input('per_page', 15);

        if ($size < 1) {
            $size = 1;
        }

        if ($size > 50) {
            $size = 50;
        }

        return $size;
    }

    protected function paginated($paginator, $serialize): JsonResponse
    {
        // نحوّل كل عنصر للشكل المطلوب
        $items = collect($paginator->items())->map($serialize)->values();

        return response()->json([
            'data' => $items,

            // معلومات الصفحات
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page'    => $paginator->lastPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
            ],

            // روابط التنقل بين الصفحات
            'links' => [
                'first' => $paginator->url(1),
                'last'  => $paginator->url($paginator->lastPage()),
                'prev'  => $paginator->previousPageUrl(),
                'next'  => $paginator->nextPageUrl(),
            ],
        ]);
    }

    /**
     * 4) سجل التدقيق: بيسجّل مين عمل شو
     * $action  = اسم العملية، مثلاً 'category.deleted'
     * $subject = السجل اللي صار عليه التغيير
     * $changes = تفاصيل إضافية (اختياري)
     */
    protected function audit(string $action, $subject, array $changes = []): void
    {
        AuditLog::create([
            'actor_id'     => request()->user()->id,   // مين الأدمن
            'action'       => $action,                 // شو عمل
            'subject_type' => $subject::class,         // على أي نوع سجل
            'subject_id'   => $subject->getKey(),      // على أي سجل بالضبط
            'changes'      => $changes,                // التفاصيل
            'ip_address'   => request()->ip(),         // من أي IP
        ]);
    }
}