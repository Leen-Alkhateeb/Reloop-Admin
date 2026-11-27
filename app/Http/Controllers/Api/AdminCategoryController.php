<?php

namespace App\Http\Controllers\Api;

use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminCategoryController extends AdminApiController
{
    public function index(Request $request): JsonResponse
    {
        $term = $this->searchTerm($request);
        $active = $request->validate([
            'active' => ['sometimes', Rule::in(['all', '1', '0'])],
        ])['active'] ?? 'all';

        $categories = Category::query()
            ->with('parent:id,name_en,name_ar')
            ->withCount(['products', 'submissions'])
            ->when($term, fn ($q) => $q->where(fn ($q) => $q
                ->where('name_en', 'like', "%{$term}%")
                ->orWhere('name_ar', 'like', "%{$term}%")
                ->orWhere('slug', 'like', "%{$term}%")))
            ->when($active !== 'all', fn ($q) => $q->where('is_active', $active === '1'))
            ->latest()
            ->paginate($this->pageSize($request))
            ->withQueryString();

        return $this->paginated($categories, fn (Category $c) => $this->serialize($c));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules());
        $data['is_active'] ??= true;

        $category = Category::create($data);
        $this->audit('category.created', $category, $data);

        return $this->respond($category, 'admin.category_saved', 201);
    }

    public function show(Category $category): JsonResponse
    {
        return $this->respond($category);
    }

    public function update(Request $request, Category $category): JsonResponse
    {
        $data = $request->validate($this->rules($category));
        $this->validateParent($data['parent_id'] ?? null, $category);

        $before = $category->only(array_keys($data));
        $category->update($data);
        $this->audit('category.updated', $category, ['before' => $before, 'after' => $data]);

        return $this->respond($category->refresh(), 'admin.category_updated');
    }

    public function destroy(Category $category): JsonResponse
    {
        abort_if(
            $category->products()->exists() || $category->submissions()->exists(),
            409,
            __('admin.category_in_use')
        );

        $id = $category->id;
        $this->audit('category.deleted', $category);
        $category->delete();

        return response()->json(['data' => ['id' => $id], 'message' => __('admin.category_deleted')]);
    }

    /* ---------- helpers ---------- */

    private function rules(?Category $category = null): array
    {
        $required = $category ? 'sometimes' : 'required';

        return [
            'name_en'     => [$required, 'string', 'max:255'],
            'name_ar'     => [$required, 'string', 'max:255'],
            'slug'        => [$required, 'string', 'alpha_dash', Rule::unique('categories', 'slug')->ignore($category?->id)],
            'icon'        => ['sometimes', 'nullable', 'string', 'max:64'],
            'base_points' => [$required, 'integer', 'min:0', 'max:100000'],
            'is_active'   => ['sometimes', 'boolean'],
            'parent_id'   => ['sometimes', 'nullable', 'integer', 'exists:categories,id'],
        ];
    }

    private function validateParent(?int $parentId, Category $category): void
    {
        $visited = [];
        $parent = $parentId ? Category::find($parentId) : null;

        while ($parent) {
            if ($parent->id === $category->id || isset($visited[$parent->id])) {
                throw ValidationException::withMessages([
                    'parent_id' => __('validation.different', ['attribute' => 'parent category', 'other' => 'itself']),
                ]);
            }
            $visited[$parent->id] = true;
            $parent = $parent->parent;
        }
    }

    private function respond(Category $category, ?string $messageKey = null, int $status = 200): JsonResponse
    {
        $category->load('parent:id,name_en,name_ar')->loadCount(['products', 'submissions']);

        return response()->json(array_filter([
            'data'    => $this->serialize($category),
            'message' => $messageKey ? __($messageKey) : null,
        ]), $status);
    }

    private function serialize(Category $c): array
    {
        return [
            'id'                => $c->id,
            'name_en'           => $c->name_en,
            'name_ar'           => $c->name_ar,
            'localized_name'    => $c->localized_name,
            'slug'              => $c->slug,
            'icon'              => $c->icon,
            'base_points'       => $c->base_points,
            'is_active'         => $c->is_active,
            'parent'            => $c->parent?->only(['id', 'name_en', 'name_ar']),
            'products_count'    => $c->products_count ?? 0,
            'submissions_count' => $c->submissions_count ?? 0,
            'created_at'        => $c->created_at?->toIso8601String(),
        ];
    }
}