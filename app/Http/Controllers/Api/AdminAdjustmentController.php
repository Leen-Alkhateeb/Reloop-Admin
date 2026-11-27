<?php

namespace App\Http\Controllers\Api;

use App\Models\PointTransaction;
use App\Models\Profile;
use App\Models\SaleFinancialRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;


class AdminAdjustmentController extends AdminApiController
{
    /**
     * POST /api/admin/wallet-adjustments
     * تعديل نقاط مستخدم (موجب = زيادة، سالب = خصم)
     */
    public function wallet(Request $request): JsonResponse
    {
        // 1) نتأكد من البيانات
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'points'  => ['required', 'integer', 'not_in:0'],
            'reason'  => ['required', 'string', 'max:500'],
        ]);

        // 2) نجيب ملف المستخدم (فيه الرصيد)
        $profile = Profile::where('user_id', $data['user_id'])->firstOrFail();

        // 3) نحسب الرصيد الجديد
        $balanceBefore = $profile->points_balance;
        $balanceAfter  = $balanceBefore + $data['points'];

        // 4) ما نسمح بالرصيد السالب
        if ($balanceAfter < 0) {
            return response()->json([
                'message' => 'الرصيد ما بصير سالب',
            ], 422);
        }

        // 5) نحفظ الرصيد الجديد
        $profile->update(['points_balance' => $balanceAfter]);

        // 6) نسجّل الحركة بسجل النقاط
        $transaction = PointTransaction::create([
            'user_id'       => $profile->user_id,
            'type'          => 'adjustment',
            'points'        => $data['points'],
            'balance_after' => $balanceAfter,
            'description'   => $data['reason'],
        ]);

        // 7) نسجّل مين عمل التعديل (دالة جاهزة بالكلاس الأب)
        $this->audit('wallet.adjustment.created', $transaction, [
            'points'         => $data['points'],
            'balance_before' => $balanceBefore,
            'balance_after'  => $balanceAfter,
            'reason'         => $data['reason'],
        ]);

        // 8) نرجّع الرد (201 = تم الإنشاء)
        return response()->json([
            'data' => [
                'transaction_id' => $transaction->id,
                'user_id'        => $transaction->user_id,
                'points'         => $transaction->points,
                'balance_before' => $balanceBefore,
                'balance_after'  => $balanceAfter,
                'reason'         => $transaction->description,
            ],
            'message' => 'تم حفظ تعديل النقاط',
        ], 201);
    }

    /**
     * POST /api/admin/sales/{sale}/adjustments
     * تصحيح مبالغ عملية بيع
     * (ما منعدّل السجل القديم، منضيف سطر تصحيح جديد)
     */
    public function sale(Request $request, SaleFinancialRecord $sale): JsonResponse
    {
        // 1) نتأكد من البيانات
        $data = $request->validate([
            'sale_delta'       => ['required', 'numeric'],   // التغيير بمبلغ البيع
            'commission_delta' => ['required', 'numeric'],   // التغيير بالعمولة
            'seller_net_delta' => ['required', 'numeric'],   // التغيير بصافي البائع
            'reason'           => ['required', 'string', 'max:500'],
        ]);

        // 2) القاعدة المحاسبية: مبلغ البيع = العمولة + صافي البائع
        $left  = round($data['sale_delta'], 2);
        $right = round($data['commission_delta'] + $data['seller_net_delta'], 2);

        if ($left != $right) {
            return response()->json([
                'message' => 'المبالغ مش متوازنة',
            ], 422);
        }

        // 3) نضيف سطر التصحيح الجديد (مربوط بالبيعة تلقائياً)
        $adjustment = $sale->adjustments()->create([
            'admin_id'         => $request->user()->id,
            'sale_delta'       => $data['sale_delta'],
            'commission_delta' => $data['commission_delta'],
            'seller_net_delta' => $data['seller_net_delta'],
            'reason'           => $data['reason'],
        ]);

        // 4) نسجّل مين عمل التصحيح
        $this->audit('sale_financial.adjustment.created', $adjustment, [
            'sale_delta'               => $adjustment->sale_delta,
            'commission_delta'         => $adjustment->commission_delta,
            'seller_net_delta'         => $adjustment->seller_net_delta,
            'reason'                   => $adjustment->reason,
            'sale_financial_record_id' => $sale->id,
        ]);

        // 5) نرجّع الرد
        return response()->json([
            'data' => [
                'id'                       => $adjustment->id,
                'sale_financial_record_id' => $adjustment->sale_financial_record_id,
                'sale_delta'               => (string) $adjustment->sale_delta,
                'commission_delta'         => (string) $adjustment->commission_delta,
                'seller_net_delta'         => (string) $adjustment->seller_net_delta,
                'reason'                   => $adjustment->reason,
            ],
            'message' => 'تم حفظ تصحيح البيع',
        ], 201);
    }
}