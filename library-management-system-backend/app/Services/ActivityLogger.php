<?php

namespace App\Services;

use App\Models\ActivityLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

class ActivityLogger
{
    public function log(
        string $module,
        string $action,
        string $description,
        ?Model $subject = null,
        ?array $oldValues = null,
        ?array $newValues = null
    ): ActivityLog {
        $actor = Auth::user();

        $activity = new ActivityLog([
            'module' => $module,
            'action' => $action,
            'description' => $description,
            'old_values' => $this->safeValues($oldValues),
            'new_values' => $this->safeValues($newValues),
            'ip_address' => request()->ip(),
            'user_agent' => request()->userAgent(),
            'created_at' => now(),
        ]);

        if ($actor) {
            $activity->causer()->associate($actor);
        }

        if ($subject) {
            $activity->subject()->associate($subject);
        }

        $activity->save();

        return $activity;
    }

    private function safeValues(?array $values): ?array
    {
        if ($values === null) {
            return null;
        }

        foreach ($values as $key => $value) {
            if (preg_match('/password|secret|token|cnic|phone|mobile|address|email|transaction_reference/i', (string) $key)) {
                unset($values[$key]);
            } elseif (is_array($value)) {
                $values[$key] = $this->safeValues($value);
            }
        }

        return $values;
    }
}
