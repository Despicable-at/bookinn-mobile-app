<#
BookInn API integration test runner (Windows PowerShell 5.1+)

Run from the backend folder:
  .\scripts\BookInn-API-Integration-Test.ps1

The script creates a temporary QA host application, host account, published test listing,
room types, one guest booking hold (then cancels it), and a guest-host conversation.
It does not charge money, request a real payout, or modify your existing guest/admin roles.
The QA host account and published QA listing remain in Supabase for mobile-app testing.
#>

$ErrorActionPreference = 'Stop'
$BaseUrl = 'http://localhost:4000/api/v1'
$script:Passed = 0
$script:Failed = 0
$script:Skipped = 0
$script:Created = [ordered]@{}

function Convert-SecureStringToPlainText {
    param([Parameter(Mandatory = $true)][Security.SecureString]$SecureValue)
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureValue)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Invoke-BookInnApi {
    param(
        [Parameter(Mandatory = $true)][ValidateSet('GET','POST','PATCH','DELETE')][string]$Method,
        [Parameter(Mandatory = $true)][string]$Path,
        [string]$Token,
        [object]$Body
    )

    $headers = @{ Accept = 'application/json' }
    if ($Token) { $headers.Authorization = "Bearer $Token" }

    $invokeArgs = @{
        Uri = ($BaseUrl + $Path)
        Method = $Method
        Headers = $headers
        ErrorAction = 'Stop'
    }
    if ($null -ne $Body) {
        $invokeArgs.ContentType = 'application/json'
        $invokeArgs.Body = ConvertTo-Json -InputObject $Body -Depth 20 -Compress
    }

    try {
        $data = Invoke-RestMethod @invokeArgs
        return [pscustomobject]@{ Ok = $true; Status = 200; Code = $null; Message = $null; Data = $data }
    }
    catch {
        $response = $_.Exception.Response
        if ($null -eq $response) {
            return [pscustomobject]@{ Ok = $false; Status = 0; Code = 'NETWORK_ERROR'; Message = $_.Exception.Message; Data = $null }
        }

        $status = 0
        try { $status = [int]$response.StatusCode } catch { }
        $raw = ''
        # Windows PowerShell 5.1 and newer PowerShell versions expose HTTP error
        # response bodies through slightly different exception properties.
        try {
            $stream = $response.GetResponseStream()
            if ($stream) {
                $reader = New-Object System.IO.StreamReader($stream)
                try { $raw = $reader.ReadToEnd() }
                finally { $reader.Dispose() }
            }
        } catch { }
        if (-not $raw -and $_.ErrorDetails -and $_.ErrorDetails.Message) {
            $raw = [string]$_.ErrorDetails.Message
        }
        if (-not $raw -and $response.Content) {
            try { $raw = [string]$response.Content } catch { }
        }

        $payload = $null
        if ($raw) {
            try { $payload = $raw | ConvertFrom-Json -ErrorAction Stop } catch { }
        }
        $code = $null
        $message = $_.Exception.Message
        if ($payload) {
            if ($payload.error -and $payload.error.code) {
                $code = [string]$payload.error.code
                if ($payload.error.message) { $message = [string]$payload.error.message }
            }
            elseif ($payload.code) {
                $code = [string]$payload.code
                if ($payload.message) { $message = [string]$payload.message }
            }
            elseif ($payload.errorCode) {
                $code = [string]$payload.errorCode
                if ($payload.message) { $message = [string]$payload.message }
            }
        }
        return [pscustomobject]@{ Ok = $false; Status = $status; Code = $code; Message = $message; Data = $payload; RawBody = $raw }
    }
}

function Assert-ApiSuccess {
    param($Result, [string]$Label)
    if (-not $Result.Ok) {
        $script:Failed++
        Write-Host ("[FAIL] {0} - HTTP {1}, {2}: {3}" -f $Label, $Result.Status, $Result.Code, $Result.Message) -ForegroundColor Red
        throw "Stopping integration tests because '$Label' failed."
    }
    $script:Passed++
    Write-Host "[PASS] $Label" -ForegroundColor Green
    return $Result.Data
}

function Assert-ApiError {
    param($Result, [string]$Label, [int]$ExpectedStatus, [string]$ExpectedCode)
    # HTTP status is authoritative for access-control checks. Some Windows
    # PowerShell builds do not expose the JSON error response body through
    # Invoke-RestMethod, so an unavailable error code must not turn a genuine
    # HTTP 403/401 into a false test failure. If a code is available, still
    # require it to match the expected code.
    $codeMismatch = $ExpectedCode -and $Result.Code -and ($Result.Code -ne $ExpectedCode)
    if ($Result.Ok -or $Result.Status -ne $ExpectedStatus -or $codeMismatch) {
        $script:Failed++
        Write-Host ("[FAIL] {0} - expected HTTP {1} / {2}; received HTTP {3} / {4}: {5}" -f $Label, $ExpectedStatus, $ExpectedCode, $Result.Status, $Result.Code, $Result.Message) -ForegroundColor Red
        throw "Stopping integration tests because '$Label' did not return the expected protection response."
    }
    $script:Passed++
    if ($ExpectedCode -and -not $Result.Code) {
        Write-Host "[PASS] $Label (HTTP $ExpectedStatus; response error code not exposed by this PowerShell version)" -ForegroundColor Green
    }
    else {
        Write-Host "[PASS] $Label (HTTP $ExpectedStatus, $ExpectedCode)" -ForegroundColor Green
    }
}

function Write-Skip {
    param([string]$Label, [string]$Reason)
    $script:Skipped++
    Write-Host "[SKIP] $Label - $Reason" -ForegroundColor Yellow
}

function Read-RequiredText {
    param([string]$Prompt)
    do { $value = Read-Host $Prompt } while ([string]::IsNullOrWhiteSpace($value))
    return $value.Trim()
}

Write-Host ''
Write-Host '==========================================' -ForegroundColor Cyan
Write-Host ' BookInn backend integration test runner ' -ForegroundColor Cyan
Write-Host '==========================================' -ForegroundColor Cyan
Write-Host "API: $BaseUrl"
Write-Host 'Keep npm run dev running in another terminal.' -ForegroundColor Yellow
Write-Host 'This run creates QA test records but does not charge or transfer money.' -ForegroundColor Yellow
Write-Host ''

# 0. Health check
$health = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/health') 'API health endpoint'

# 1. Credentials and role logins
$adminEmail = Read-RequiredText 'BookInn administrator email'
$adminSecure = Read-Host 'BookInn administrator password' -AsSecureString
$adminPassword = Convert-SecureStringToPlainText $adminSecure
$adminSecure.Dispose()
$adminLogin = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/login' -Body @{ email = $adminEmail; password = $adminPassword }) 'Administrator login'
$adminPassword = $null
if ($adminLogin.user.role -ne 'admin') { throw 'The supplied administrator account did not return role=admin.' }
$adminToken = $adminLogin.accessToken
$adminHeadersToken = $adminToken
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/auth/me' -Token $adminToken) 'Administrator /auth/me'

$guestEmail = Read-RequiredText 'Existing VERIFIED guest email (the account you registered earlier)'
$guestSecure = Read-Host 'Existing guest password' -AsSecureString
$guestPassword = Convert-SecureStringToPlainText $guestSecure
$guestSecure.Dispose()
$guestLogin = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/login' -Body @{ email = $guestEmail; password = $guestPassword }) 'Guest login'
if ($guestLogin.user.role -ne 'guest') { throw "The supplied test account must still have role=guest; received '$($guestLogin.user.role)' instead." }
$guestToken = $guestLogin.accessToken
$guestRefreshToken = $guestLogin.refreshToken
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/auth/me' -Token $guestToken) 'Guest /auth/me'

# 2. Role isolation checks
Assert-ApiError (Invoke-BookInnApi -Method GET -Path '/admin/overview' -Token $guestToken) 'Guest blocked from platform admin' 403 'FORBIDDEN'
Assert-ApiError (Invoke-BookInnApi -Method GET -Path '/host/overview' -Token $guestToken) 'Guest blocked from host workspace' 403 'HOST_ACCESS_REQUIRED'
Assert-ApiError (Invoke-BookInnApi -Method GET -Path '/host/overview' -Token $adminToken) 'Admin kept separate from host workspace' 403 'HOST_ACCESS_REQUIRED'
Assert-ApiError (Invoke-BookInnApi -Method GET -Path '/properties/mine' -Token $adminToken) 'Admin has no host listings route access' 403 'HOST_ACCESS_REQUIRED'

# 3. Admin overview/user/application APIs
$adminOverview = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/admin/overview' -Token $adminToken) 'Platform-wide admin overview'
$adminUsers = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/admin/users' -Token $adminToken) 'Admin user directory'
$adminApps = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host-applications/admin?status=pending' -Token $adminToken) 'Admin pending host application queue'

# 4. Submit a fresh QA host application (unregistered applicant; approval must require activation)
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss')
$hostEmail = "bookinn.qa.host.$stamp@example.com"
$propertyName = "BookInn API Test Hostel $stamp"
$hostAppBody = @{
    applicantName = 'BookInn QA Host'
    email = $hostEmail
    phone = '+233200000000'
    businessName = "BookInn QA Accommodation $stamp"
    propertyTypes = @('hostel','guest_house')
    businessAddress = 'Ayeduase, Kumasi, Ashanti Region, Ghana'
    notes = 'Temporary integration-test application. Created by the BookInn API test runner.'
}
$applicationResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/host-applications' -Body $hostAppBody) 'Public host application submission'
$applicationId = $applicationResponse.application.id
$script:Created.HostApplicationId = $applicationId
$script:Created.HostEmail = $hostEmail

$pendingApps = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host-applications/admin?status=pending' -Token $adminToken) 'Admin sees submitted host application'
$pendingApp = $pendingApps.applications | Where-Object { $_.id -eq $applicationId } | Select-Object -First 1
if (-not $pendingApp) { throw 'Submitted QA host application was not found in the admin review queue.' }

$decision = Assert-ApiSuccess (Invoke-BookInnApi -Method PATCH -Path "/host-applications/admin/$applicationId/decision" -Token $adminToken -Body @{ status = 'approved'; decisionNote = 'Approved by automated BookInn integration test.' }) 'Admin approves host application'
if (-not $decision.activationRequired) { throw 'Expected a new/unregistered applicant to require host activation.' }

# 5. Activate approved host through the development email-code flow
$resetRequest = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/password/reset/request' -Body @{ email = $hostEmail }) 'Approved host activation code request'
$activationCode = $resetRequest.developmentCode
if (-not $activationCode) {
    Write-Host 'No developmentCode was returned. Copy the [DEV EMAIL CODE] host activation code from the backend terminal.' -ForegroundColor Yellow
    $activationCode = Read-RequiredText 'Host activation code'
}
$hostSecure = Read-Host 'Set a password for this temporary QA host account (minimum 8 characters)' -AsSecureString
$hostPassword = Convert-SecureStringToPlainText $hostSecure
$hostSecure.Dispose()
if ($hostPassword.Length -lt 8) { throw 'Host password must contain at least 8 characters.' }
$activation = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/password/reset/confirm' -Body @{ email = $hostEmail; code = $activationCode; newPassword = $hostPassword }) 'Approved host activation and first password set'
$hostLogin = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/login' -Body @{ email = $hostEmail; password = $hostPassword }) 'Approved host login'
if ($hostLogin.user.role -ne 'host' -or -not $hostLogin.user.hostApproved) { throw 'Activated account did not return an approved host role.' }
$hostToken = $hostLogin.accessToken
$script:Created.HostEmail = $hostEmail

# 6. Host role and host-only endpoints
Assert-ApiError (Invoke-BookInnApi -Method GET -Path '/admin/overview' -Token $hostToken) 'Host blocked from platform admin' 403 'FORBIDDEN'
$hostOverviewBefore = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host/overview?period=month' -Token $hostToken) 'Host dashboard overview'
$hostListingsBefore = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/properties/mine' -Token $hostToken) 'Host-owned listing directory'
$hostBookingsBefore = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/bookings/host' -Token $hostToken) 'Host booking directory'
$hostPayoutBalance = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host/payout/balance' -Token $hostToken) 'Host payout balance (free mode)'
$hostPayoutAccounts = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host/payout-accounts' -Token $hostToken) 'Host payout account directory'
$hostPayoutHistory = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host/payouts' -Token $hostToken) 'Host payout history'
Assert-ApiError (Invoke-BookInnApi -Method POST -Path '/host/payouts' -Token $hostToken -Body @{ amount = 1; narration = 'Integration test; must remain disabled in free mode.' }) 'Automatic MoMo payouts disabled in free mode' 503 'PAYOUTS_DISABLED'

# 7. Create parent property + differentiated nightly/annual room types
$placeholderPhoto = 'https://placehold.co/1200x800/png?text=BookInn+API+Test+Property'
$propertyBody = @{
    name = $propertyName
    kind = 'hostel'
    description = 'Temporary integration-test hostel. Safe to archive after testing.'
    address = 'Ayeduase, Kumasi, Ashanti Region, Ghana'
    area = 'Ayeduase'
    city = 'Kumasi'
    region = 'Ashanti'
    countryCode = 'GH'
    latitude = 6.6745
    longitude = -1.5716
    amenities = @('Security','High speed internet','Study area')
    photos = @(@{ url = $placeholderPhoto; altText = 'BookInn API test property'; isCover = $true })
    roomTypes = @(
        @{
            name = 'QA Two-Person Shared Room'
            description = 'Nightly test room for booking and availability checks.'
            capacity = 2
            price = 850
            pricePeriod = 'night'
            availableUnits = 3
            unitLabel = 'room'
            amenities = @('Study desk','Wi-Fi','Wardrobe')
            photos = @(@{ url = 'https://placehold.co/900x600/png?text=Nightly+Room'; altText = 'Test nightly room' })
        },
        @{
            name = 'QA Academic-Year Room'
            description = 'Annual price-period test room.'
            capacity = 1
            price = 9000
            pricePeriod = 'year'
            availableUnits = 2
            unitLabel = 'room'
            amenities = @('Study desk','Wardrobe')
            photos = @(@{ url = 'https://placehold.co/900x600/png?text=Annual+Room'; altText = 'Test annual room' })
        }
    )
}
$createdPropertyResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/properties' -Token $hostToken -Body $propertyBody) 'Host creates property with nested room types'
$property = $createdPropertyResponse.property
$propertyId = $property.id
$script:Created.PropertyId = $propertyId
$nightRoom = $property.roomTypes | Where-Object { $_.pricePeriod -eq 'night' } | Select-Object -First 1
$annualRoom = $property.roomTypes | Where-Object { $_.pricePeriod -eq 'year' } | Select-Object -First 1
if (-not $nightRoom -or -not $annualRoom) { throw 'Created property did not return both nightly and annual room types.' }
$script:Created.NightlyRoomTypeId = $nightRoom.id
$script:Created.AnnualRoomTypeId = $annualRoom.id

# Test separate add/edit room-type endpoints
$extraRoomResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path "/properties/$propertyId/room-types" -Token $hostToken -Body @{
    name = 'QA Private Single Room'; description = 'Room type add/edit endpoint test.'; capacity = 1; price = 1200; pricePeriod = 'night'; availableUnits = 2; unitLabel = 'room'; amenities = @('Air conditioning','Private bathroom'); photos = @()
}) 'Host adds a separate room type'
$extraRoomId = $extraRoomResponse.roomType.id
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method PATCH -Path "/properties/$propertyId/room-types/$extraRoomId" -Token $hostToken -Body @{ description = 'Updated by integration test.'; availableUnits = 2 }) 'Host edits a room type'
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method PATCH -Path "/properties/$propertyId" -Token $hostToken -Body @{ description = 'Updated test listing description.'; amenities = @('Security','High speed internet','Study area','Reception') }) 'Host edits parent property details'

# Publish requires at least one general image and one available room/unit type.
$published = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path "/properties/$propertyId/publish" -Token $hostToken -Body @{}) 'Host publishes property with general image and available room inventory'
if ($published.property.status -ne 'published') { throw 'Property publish endpoint did not return published status.' }
$script:Created.PropertyName = $propertyName

# 8. Public discovery and guest property access
$encodedName = [uri]::EscapeDataString($propertyName)
$searchResult = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path "/properties?q=$encodedName" ) 'Public property search'
$foundProperty = $searchResult.properties | Where-Object { $_.id -eq $propertyId } | Select-Object -First 1
if (-not $foundProperty) { throw 'Published test property was not returned by public search.' }
$propertyDetailsResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path "/properties/$propertyId") 'Public property details with room types'
$propertyDetails = $propertyDetailsResponse.property
if ($propertyDetails.roomTypes.Count -lt 3) { throw 'Expected at least three room types in property details.' }
$roomId = $nightRoom.id

# 9. Guest save/bookmark, messages, availability and booking
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path "/account/bookmarks/$propertyId" -Token $guestToken -Body @{}) 'Guest saves property'
$bookmarks = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/account/bookmarks' -Token $guestToken) 'Guest bookmark list'
if (-not ($bookmarks.bookmarks | Where-Object { $_.id -eq $propertyId })) { throw 'Saved property was not returned in the guest bookmarks list.' }

$conversationResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/messages' -Token $guestToken -Body @{ propertyId = $propertyId; subject = 'API integration test'; message = 'Hello host, this is a BookInn integration test inquiry.' }) 'Guest starts property conversation'
$conversationId = $conversationResponse.conversationId
$hostConversations = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/messages' -Token $hostToken) 'Host sees guest conversation'
$hostReply = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path "/messages/$conversationId/messages" -Token $hostToken -Body @{ body = 'Hello guest, your integration test message was received.' }) 'Host replies to guest conversation'
$guestMessages = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path "/messages/$conversationId/messages" -Token $guestToken) 'Guest reads conversation thread'
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method PATCH -Path "/messages/$conversationId/read" -Token $guestToken -Body @{}) 'Guest marks conversation read'
$guestNotifications = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/account/notifications' -Token $guestToken) 'Guest notification inbox'
$hostNotifications = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/account/notifications' -Token $hostToken) 'Host notification inbox'

$checkIn = (Get-Date).ToUniversalTime().Date.AddDays(45).ToString('yyyy-MM-dd')
$checkOut = (Get-Date).ToUniversalTime().Date.AddDays(47).ToString('yyyy-MM-dd')
$availabilityPath = ('/bookings/availability?roomTypeId={0}&checkIn={1}&checkOut={2}&units=1' -f [uri]::EscapeDataString([string]$roomId), $checkIn, $checkOut)
$availability = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path $availabilityPath) 'Room-type availability check'
if (-not $availability.available) { throw 'Newly published nightly room type should have available units.' }

$capacityPath = @{ roomTypeId = $roomId; checkIn = $checkIn; checkOut = $checkOut; guests = 3; units = 1; paymentMethod = 'card' }
Assert-ApiError (Invoke-BookInnApi -Method POST -Path '/bookings' -Token $guestToken -Body $capacityPath) 'Booking rejects guest count above room capacity' 400 'GUEST_LIMIT_EXCEEDED'

$bookingResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/bookings' -Token $guestToken -Body @{ roomTypeId = $roomId; checkIn = $checkIn; checkOut = $checkOut; guests = 2; units = 1; paymentMethod = 'card' }) 'Guest creates booking hold'
$booking = $bookingResponse.booking
$bookingId = $booking.id
$script:Created.BookingId = $bookingId
if ($booking.status -ne 'pending_payment') { throw "Expected pending_payment booking status, got '$($booking.status)'" }
$guestBookings = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/bookings/mine' -Token $guestToken) 'Guest booking history'
$hostBookings = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/bookings/host' -Token $hostToken) 'Host sees booking request'

# Budget-mode payment must refuse to start a real charge.
Assert-ApiError (Invoke-BookInnApi -Method POST -Path '/payments/initialize' -Token $guestToken -Body @{ bookingId = $bookingId; method = 'card' }) 'Online payments remain disabled in zero-cost mode' 503 'PAYMENTS_DISABLED'

# A guest cannot review a pending/uncompleted stay.
Assert-ApiError (Invoke-BookInnApi -Method POST -Path '/reviews' -Token $guestToken -Body @{ bookingId = $bookingId; rating = 5; title = 'Premature test review'; body = 'This review must be blocked before checkout.' }) 'Review blocked before checkout/stay completion' 403 'REVIEW_NOT_ELIGIBLE'

# Cancel the pending unpaid hold so inventory is released and no real refund is involved.
$cancelled = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path "/bookings/$bookingId/cancel" -Token $guestToken -Body @{ reason = 'BookInn integration-test cleanup of unpaid hold.' }) 'Guest cancels unpaid booking hold'
$availabilityAfterCancel = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path $availabilityPath) 'Room inventory released after cancellation'
if ($availabilityAfterCancel.availableUnits -lt 3) { throw 'Expected all three room units to be available after the test hold was cancelled.' }
$travelHistory = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/account/travel-history' -Token $guestToken) 'Guest travel history'
$publicReviews = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path "/reviews/property/$propertyId") 'Public property reviews endpoint'

# 10. Host listing analytics and admin oversight
$hostOverviewAfter = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host/overview?period=month' -Token $hostToken) 'Host dashboard includes test listing activity'
$propertyIdEncoded = [uri]::EscapeDataString($propertyId)
$hostAnalytics = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path "/host/analytics?propertyId=$propertyIdEncoded" -Token $hostToken) 'Per-listing and room-type analytics'
$hostOwnListings = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/properties/mine' -Token $hostToken) 'Host sees own listings'
# Also verify annual pricing end-to-end: one full 365-day period is one billing unit.
$annualCheckInDate = (Get-Date).ToUniversalTime().Date.AddDays(60)
$annualCheckOutDate = $annualCheckInDate.AddDays(365)
$annualCheckIn = $annualCheckInDate.ToString('yyyy-MM-dd')
$annualCheckOut = $annualCheckOutDate.ToString('yyyy-MM-dd')
$annualShortCheckOut = $annualCheckInDate.AddDays(180).ToString('yyyy-MM-dd')
$annualBad = Invoke-BookInnApi -Method POST -Path '/bookings' -Token $guestToken -Body @{ roomTypeId = $annualRoom.id; checkIn = $annualCheckIn; checkOut = $annualShortCheckOut; guests = 1; units = 1; paymentMethod = 'card' }
Assert-ApiError $annualBad 'Annual room rejects stays shorter than 365 days' 400 'INVALID_STAY_DATES'
$annualBookingResponse = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/bookings' -Token $guestToken -Body @{ roomTypeId = $annualRoom.id; checkIn = $annualCheckIn; checkOut = $annualCheckOut; guests = 1; units = 1; paymentMethod = 'card' }) 'Guest creates annual room booking hold'
$annualBooking = $annualBookingResponse.booking
if ($annualBooking.pricePeriod -ne 'year' -or $annualBooking.billingUnits -ne 1 -or [decimal]$annualBooking.subtotal -ne [decimal]9000) { throw 'Annual booking pricing did not return one GHS 9,000 annual billing unit.' }
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path "/bookings/$($annualBooking.id)/cancel" -Token $guestToken -Body @{ reason = 'BookInn annual pricing integration-test cleanup.' }) 'Cancel unpaid annual booking hold'

$adminBookingDirectory = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/admin/bookings' -Token $adminToken) 'Admin platform booking oversight'
$adminOverviewAfter = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/admin/overview' -Token $adminToken) 'Admin platform analytics after QA records'
$adminRevenueReport = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/admin/reports/revenue' -Token $adminToken) 'Admin platform revenue report'
$adminAudit = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/admin/audit' -Token $adminToken) 'Admin audit log'
$approvedApplications = Assert-ApiSuccess (Invoke-BookInnApi -Method GET -Path '/host-applications/admin?status=approved' -Token $adminToken) 'Admin approved host application history'

# 11. Automatic payout is still disabled. Do not submit a real transfer.
# Add MoMo account is deliberately not tested here because it writes account data;
# the GET endpoints and disabled transfer safeguard are tested above.

# 12. Refresh-token rotation and logout, using the test guest session only.
$refresh = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/refresh' -Body @{ refreshToken = $guestRefreshToken }) 'Guest refresh-token rotation'
Assert-ApiError (Invoke-BookInnApi -Method POST -Path '/auth/refresh' -Body @{ refreshToken = $guestRefreshToken }) 'Old refresh token cannot be reused after rotation' 401 'INVALID_REFRESH_TOKEN'
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method POST -Path '/auth/logout' -Token $refresh.accessToken -Body @{ refreshToken = $refresh.refreshToken }) 'Guest logout revokes rotated refresh token'
Assert-ApiError (Invoke-BookInnApi -Method POST -Path '/auth/refresh' -Body @{ refreshToken = $refresh.refreshToken }) 'Logged-out refresh token cannot be reused' 401 'INVALID_REFRESH_TOKEN'

# 13. Cleanup only the guest bookmark; retain QA host/listing/booking data for mobile testing.
$null = Assert-ApiSuccess (Invoke-BookInnApi -Method DELETE -Path "/account/bookmarks/$propertyId" -Token $guestToken) 'Remove QA property bookmark'

Write-Host ''
Write-Host '==========================================' -ForegroundColor Cyan
Write-Host ' BookInn integration test summary        ' -ForegroundColor Cyan
Write-Host '==========================================' -ForegroundColor Cyan
Write-Host ("Passed: {0}" -f $script:Passed) -ForegroundColor Green
Write-Host ("Failed: {0}" -f $script:Failed) -ForegroundColor Red
Write-Host ("Skipped: {0}" -f $script:Skipped) -ForegroundColor Yellow
Write-Host ''
Write-Host 'QA records created in Supabase:' -ForegroundColor Cyan
Write-Host "Host email: $hostEmail"
Write-Host "Property:   $propertyName"
Write-Host "Property ID: $propertyId"
Write-Host "Booking ID:  $bookingId (cancelled unpaid test hold)"
Write-Host ''
Write-Host 'The existing guest account remains a guest. The new QA host account is approved and activated.' -ForegroundColor Green
Write-Host 'The QA property remains published so you can inspect it in the mobile app.' -ForegroundColor Green
Write-Host 'No real payment or MoMo transfer was attempted.' -ForegroundColor Green
Write-Host 'Remember the test host password you entered; the email is a local QA address and cannot receive real email.' -ForegroundColor Yellow
