<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class EnglishWords implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || preg_match('/\A[A-Za-z]+(?: +[A-Za-z]+)*\z/', $value) !== 1) {
            $fail('The :attribute may contain English letters and spaces between words only.');
        }
    }
}
