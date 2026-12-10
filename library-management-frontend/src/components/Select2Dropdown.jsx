
import { useEffect, useRef } from 'react';
import $ from '../utils/select2';

export default function Select2Dropdown({
    options = [],
    value = '',
    onChange,
    placeholder = 'Select an option',
    multiple = false,
}) {
    const selectRef = useRef(null);

    useEffect(() => {
        const $select = $(selectRef.current);

        $select.select2({
            width: '100%',
            placeholder,
            allowClear: true,
            multiple,
        });

        $select.on('change', function () {
            const selectedValue = $(this).val();
            onChange?.(selectedValue);
        });

        return () => {
            $select.off('change');
            if ($select.hasClass('select2-hidden-accessible')) {
                $select.select2('destroy');
            }
        };
    }, []);

    useEffect(() => {
        const $select = $(selectRef.current);

        $select.val(value).trigger('change.select2');
    }, [value]);

    return (
        <select
            ref={selectRef}
            multiple={multiple}
            style={{ width: '100%' }}
        >
            {!multiple && <option value="" />}
            {options.map((option) => (
                <option key={option.id} value={option.id}>
                    {option.name}
                </option>
            ))}
        </select>
    );
}
