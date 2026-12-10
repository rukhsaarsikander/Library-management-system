
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Library Management Summary Report</title>

    <style>
        body {
            font-family: DejaVu Sans, sans-serif;
            font-size: 11px;
            color: #334155;
        }

        .header {
            text-align: center;
            border-bottom: 2px solid #2563eb;
            padding-bottom: 15px;
            margin-bottom: 20px;
        }

        h1 {
            color: #1e3a8a;
            margin-bottom: 5px;
        }

        h2 {
            color: #1e40af;
            margin-top: 25px;
            font-size: 15px;
        }

        .date {
            color: #64748b;
            font-size: 10px;
        }

        .stats {
            width: 100%;
            border-collapse: collapse;
        }

        .stats td {
            width: 25%;
            padding: 12px;
            text-align: center;
            background: #eff6ff;
            border: 4px solid white;
        }

        .number {
            font-size: 20px;
            font-weight: bold;
            color: #1d4ed8;
        }

        table.details {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
        }

        .details th {
            background: #1e3a8a;
            color: white;
            padding: 9px;
            text-align: left;
        }

        .details td {
            border: 1px solid #cbd5e1;
            padding: 8px;
        }

        .details tr:nth-child(even) {
            background: #f8fafc;
        }

        .details thead {
            display: table-header-group;
        }

        .details tr {
            page-break-inside: avoid;
        }

        .empty {
            text-align: center;
            color: #64748b;
        }

        .footer {
            margin-top: 25px;
            text-align: center;
            color: #64748b;
            font-size: 9px;
        }
    </style>
</head>

<body>

    <div class="header">
        <h1>Library Management Summary Report</h1>
        <p>Complete Overview of Library Activities</p>
        <p class="date">
            Generated on:
            {{ $generatedAt->format('d M Y, h:i A') }}
        </p>
    </div>

    <h2>1. Library Statistics</h2>

    <table class="stats">
        <tr>
            <td>
                <div class="number">{{ $totalTitles }}</div>
                Total Book Titles
            </td>

            <td>
                <div class="number">{{ $totalCopies }}</div>
                Total Book Copies
            </td>

            <td>
                <div class="number">{{ $availableCopies }}</div>
                Available Copies
            </td>

            <td>
                <div class="number">{{ $borrowedCopies }}</div>
                Borrowed Copies
            </td>
        </tr>
    </table>

    <h2>2. Borrowing Summary</h2>

    <table class="stats">
        <tr>
            <td>
                <div class="number">{{ $totalBorrowings }}</div>
                Total Borrowing Records
            </td>

            <td>
                <div class="number">{{ $activeBorrowings }}</div>
                Active Borrowings
            </td>

            <td>
                <div class="number">{{ $overdueBorrowings }}</div>
                Overdue Books
            </td>
        </tr>
    </table>

    <h2>3. Overdue Books ({{ $overdueRecords->count() }})</h2>

    <table class="details">
        <thead>
            <tr>
                <th>Member Name</th>
                <th>Book Title</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Days Overdue</th>
            </tr>
        </thead>
        <tbody>
            @forelse($overdueRecords as $borrowing)
                <tr>
                    <td>{{ $borrowing->borrower->full_name ?? 'N/A' }}</td>
                    <td>{{ $borrowing->bookCopy->book->title ?? 'N/A' }}</td>
                    <td>{{ $borrowing->borrowed_at ? \Carbon\Carbon::parse($borrowing->borrowed_at)->format('d M Y') : 'N/A' }}</td>
                    <td>{{ $borrowing->due_date ? \Carbon\Carbon::parse($borrowing->due_date)->format('d M Y') : 'N/A' }}</td>
                    <td>{{ \Carbon\Carbon::parse($borrowing->due_date)->startOfDay()->diffInDays($generatedAt->copy()->startOfDay()) }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="5" class="empty">There are no overdue books.</td>
                </tr>
            @endforelse
        </tbody>
    </table>

    <h2>4. Recent Borrowing Details</h2>

    <table class="details">
        <thead>
            <tr>
                <th>Member Name</th>
                <th>Book Title</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Return Date</th>
                <th>Status</th>
            </tr>
        </thead>

        <tbody>
            @forelse($recentBorrowings as $borrowing)
                <tr>
                    <td>
                        {{ $borrowing->borrower->full_name ?? 'N/A' }}
                    </td>

                    <td>
                        {{ $borrowing->bookCopy->book->title ?? 'N/A' }}
                    </td>

                    <td>
                        {{ $borrowing->borrowed_at
                            ? \Carbon\Carbon::parse($borrowing->borrowed_at)->format('d M Y')
                            : 'N/A' }}
                    </td>

                    <td>
                        {{ $borrowing->due_date
                            ? \Carbon\Carbon::parse($borrowing->due_date)->format('d M Y')
                            : 'N/A' }}
                    </td>

                    <td>
                        {{ $borrowing->returned_at
                            ? \Carbon\Carbon::parse($borrowing->returned_at)->format('d M Y')
                            : 'Not Returned' }}
                    </td>

                    <td>{{ ucfirst($borrowing->status) }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="6" class="empty">No borrowing records found.</td>
                </tr>
            @endforelse
        </tbody>
    </table>

    <h2>5. Fine and Payment Summary</h2>

    <table class="stats">
        <tr>
            <td>
                <div class="number">{{ $fineCount }}</div>
                Fine Records
            </td>
            <td>
                <div class="number">
                    {{ number_format($totalFines, 2) }}
                </div>
                Total Fines Generated
            </td>

            <td>
                <div class="number">
                    {{ number_format($paidFines, 2) }}
                </div>
                Total Amount Paid
            </td>

            <td>
                <div class="number">
                    {{ number_format($outstandingFines, 2) }}
                </div>
                Outstanding Amount
            </td>
        </tr>
        <tr>
            <td>
                <div class="number">{{ $paymentCount }}</div>
                Payments Recorded
            </td>
            <td>
                <div class="number">{{ number_format($totalPayments, 2) }}</div>
                Total Payments Received
            </td>
            <td colspan="2">
                <div class="number">{{ $paymentMethods->count() }}</div>
                Payment Methods Used
            </td>
        </tr>
    </table>

    @if($paymentMethods->isNotEmpty())
        <table class="details">
            <thead>
                <tr>
                    <th>Payment Method</th>
                    <th>Payments</th>
                    <th>Amount Received</th>
                </tr>
            </thead>
            <tbody>
                @foreach($paymentMethods as $method)
                    <tr>
                        <td>{{ ucfirst(str_replace('_', ' ', $method->payment_method)) }}</td>
                        <td>{{ $method->payment_count }}</td>
                        <td>{{ number_format((float) $method->total_amount, 2) }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    <div class="footer">
        This report was automatically generated by the Library
        Management System.
    </div>

</body>
</html>
