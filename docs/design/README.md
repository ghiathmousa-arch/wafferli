# تصميم وفرلي — المرجع للواجهات

هاد الفولدر نسخة من كانفس التصميم (Wafferli customer app) بتاريخ 17 كانون الأول 2026. **هو المرجع الوحيد لشكل كل شاشة.**

## كيف تقرا الملفات

- كل شاشة ملف `screens/<Name>.dc.html`. ما بتنفتح صح بالمتصفح لحالها (بتحتاج runtime الكانفس)، بس **اقرأ الكود نفسه**: كل الألوان والمسافات والخطوط والنصوص العربية مكتوبة inline.
- `<dc-import name="X">` يعني الشاشة بتستعمل المكوّن `screens/X.dc.html`. هدول لازم يصيروا components قابلة لإعادة الاستعمال.
- `{{ ... }}` وكلاس `Component` تحت = حالات وبيانات تجريبية، مو منطق حقيقي.
- `/_blob/eb6cb914ca9b4c0251d778eb4c0ff771` = **اللوغو** (`assets/logo.jpg`). باقي `/_blob/...` رسومات أكل تجريبية مكان صور العروض، استبدلها بصور حقيقية أو placeholder.
- الألوان والخطوط والمقاسات الرسمية: `tokens.json`. الخط: Cairo.
- النصوص يلي بالتصميم هي النصوص النهائية للواجهة (عربي، RTL).

## الشاشات

### لوحة الأدمن /admin (Admin dashboard)

| الملف | الشاشة | المقاس |
| --- | --- | --- |
| `screens/AdminLogin.dc.html` | Login · Desktop | 1440×900 |
| `screens/AdminLoginLocked.dc.html` | Login · Locked · Desktop | 1440×900 |
| `screens/AdminLoginM.dc.html` | Login · Mobile | 390×844 |
| `screens/AdminLoginMForgot.dc.html` | Forgot password tooltip | 390×844 |
| `screens/AdminLoginMError.dc.html` | Wrong password | 390×844 |
| `screens/AdminLoginMLocked.dc.html` | Locked | 390×844 |
| `screens/AdminHome.dc.html` | Home | 1440×900 |
| `screens/AdminOrders.dc.html` | Live orders | 1440×900 |
| `screens/AdminOrderDrawer.dc.html` | Order drawer | 1440×900 |
| `screens/AdminOrderCancel.dc.html` | Cancel order modal | 1440×900 |
| `screens/AdminOrderStatus.dc.html` | Change status modal | 1440×900 |
| `screens/AdminOrdersMobile.dc.html` | Live orders · Mobile | 390×1360 |
| `screens/AdminStores.dc.html` | Stores list | 1440×900 |
| `screens/AdminStore.dc.html` | Store profile · Overview | 1440×900 |
| `screens/AdminStoreStatus.dc.html` | Change store status | 1440×900 |
| `screens/AdminStoreViolations.dc.html` | Violations + add | 1440×900 |
| `screens/AdminStoreAccounts.dc.html` | Accounts | 1440×900 |
| `screens/AdminInvites.dc.html` | Invite links | 1440×900 |
| `screens/AdminInviteCreate.dc.html` | Create invite | 1440×900 |
| `screens/AdminInviteCreated.dc.html` | Invite created | 1440×900 |
| `screens/AdminInvitesPending.dc.html` | Pending approvals | 1440×900 |
| `screens/AdminInviteReject.dc.html` | Reject modal | 1440×900 |
| `screens/AdminInviteEdit.dc.html` | Request edits modal | 1440×900 |
| `screens/AdminReview.dc.html` | New offer | 1440×900 |
| `screens/AdminReviewEdit.dc.html` | Edited offer · diff | 1440×900 |
| `screens/AdminReviewReject.dc.html` | Reject modal | 1440×900 |
| `screens/AdminReviewEmpty.dc.html` | Empty queue | 1440×900 |
| `screens/AdminCustomers.dc.html` | Customers list | 1440×900 |
| `screens/AdminCustomer.dc.html` | Customer profile · Orders | 1440×900 |
| `screens/AdminCustomerDevices.dc.html` | Customer · Devices | 1440×900 |
| `screens/AdminCustomerBan.dc.html` | Temporary ban modal | 1440×900 |
| `screens/AdminComplaints.dc.html` | Complaints list | 1440×900 |
| `screens/AdminComplaint.dc.html` | Complaint detail | 1440×900 |
| `screens/AdminCategories.dc.html` | Categories | 1440×900 |
| `screens/AdminCategoryAdd.dc.html` | Add category | 1440×900 |
| `screens/AdminAreas.dc.html` | Areas | 1440×900 |
| `screens/AdminAreaEdit.dc.html` | Edit area | 1440×900 |
| `screens/AdminDailyOffer.dc.html` | Deal of the day | 1440×900 |
| `screens/AdminDailyPick.dc.html` | Pick offer modal | 1440×900 |
| `screens/AdminPush.dc.html` | General push | 1440×1180 |
| `screens/AdminStats.dc.html` | Statistics | 1440×1400 |
| `screens/AdminSettings.dc.html` | Settings | 1440×1300 |
| `screens/AdminSettingsConfirm.dc.html` | Min version confirm | 1440×900 |
| `screens/AdminAudit.dc.html` | Audit log | 1440×900 |
| `screens/AdminErrors.dc.html` | Errors | 1440×900 |

### لوحة المحل /store (Shop dashboard)

| الملف | الشاشة | المقاس |
| --- | --- | --- |
| `screens/DashBlocks.dc.html` | Dashboard building blocks | 1000×1300 |
| `screens/DashTopBar.dc.html` | DashTopBar | 390×76 |
| `screens/DashNav.dc.html` | DashNav | 390×72 |
| `screens/StatusChip.dc.html` | StatusChip | 120×28 |
| `screens/DashLogin.dc.html` | Login | 390×844 |
| `screens/DashLoginForgot.dc.html` | Login · Forgot password | 390×844 |
| `screens/DashLoginError.dc.html` | Login · Wrong password | 390×844 |
| `screens/DashLoginLoading.dc.html` | Login · Loading | 390×844 |
| `screens/DashLoginReview.dc.html` | Login · Awaiting approval | 390×844 |
| `screens/DashLoginSuspended.dc.html` | Login · Suspended | 390×844 |
| `screens/DashLoginDesktop.dc.html` | Login · Desktop 1440 | 1440×900 |
| `screens/DashRegister.dc.html` | Registration (invite link) | 390×1260 |
| `screens/DashRegisterSent.dc.html` | Registration · Awaiting review | 390×844 |
| `screens/DashSetup1.dc.html` | Setup · Step 1 (install + hours) | 390×1760 |
| `screens/DashSetup2.dc.html` | Setup · Step 2 (delivery) | 390×1780 |
| `screens/DashSetup3.dc.html` | Setup · Step 3 (policy) | 390×1760 |
| `screens/DashHome.dc.html` | Home | 390×1210 |
| `screens/DashHomeCalm.dc.html` | Home · No new orders | 390×1040 |
| `screens/DashNewOrder.dc.html` | New-order alert · First-time customer | 390×844 |
| `screens/DashNewOrderReturning.dc.html` | New-order alert · Returning customer, pickup | 390×844 |
| `screens/DashOrders.dc.html` | Orders · New | 390×844 |
| `screens/DashOrdersReady.dc.html` | Orders · Ready | 390×844 |
| `screens/DashOrdersDone.dc.html` | Orders · Finished | 390×960 |
| `screens/DashOrdersEmpty.dc.html` | Orders · Empty | 390×844 |
| `screens/DashOrder.dc.html` | Order · New (delivery) | 390×1280 |
| `screens/DashOrderPickup.dc.html` | Order · New (pickup) | 390×960 |
| `screens/DashOrderAccepted.dc.html` | Order · Accepted, loyalty discount | 390×1200 |
| `screens/DashOrderReject.dc.html` | Reject reason sheet | 390×844 |
| `screens/DashOrderCancel.dc.html` | Cancel reason sheet · Other | 390×844 |
| `screens/DashInvoice.dc.html` | Printed invoice · 80mm | 300×860 |
| `screens/DashAddOffer.dc.html` | Add offer · Empty | 390×2260 |
| `screens/DashAddOfferFilled.dc.html` | Add offer · Discount, filled | 390×3740 |
| `screens/DashAddOfferFixed.dc.html` | Add offer · Fixed price | 390×3760 |
| `screens/DashOfferOptions.dc.html` | Options section | 358×1960 |
| `screens/DashOfferOptionsEmpty.dc.html` | Options section · Empty | 358×260 |
| `screens/DashOffers.dc.html` | My offers · Published | 390×1000 |
| `screens/DashOffersMenu.dc.html` | My offers · Row menu | 390×844 |
| `screens/DashOffersReview.dc.html` | My offers · In review | 390×844 |
| `screens/DashOffersEnded.dc.html` | My offers · Ended | 390×844 |
| `screens/DashBulkPrices.dc.html` | Bulk prices | 390×1000 |
| `screens/DashBulkPricesApplied.dc.html` | Bulk prices · After +10% | 390×1300 |
| `screens/DashSettings.dc.html` | Settings menu | 390×1480 |
| `screens/DashSettingsLogout.dc.html` | Logout confirm | 390×844 |
| `screens/DashShopInfo.dc.html` | Shop info | 390×1030 |
| `screens/DashHours.dc.html` | Working hours | 390×1180 |
| `screens/DashDelivery.dc.html` | Delivery, areas, minimum order | 390×1720 |
| `screens/DashPolicy.dc.html` | Exchange policy | 390×844 |
| `screens/DashPayments.dc.html` | Payment methods | 390×844 |
| `screens/DashLoyalty.dc.html` | Loyalty program | 390×900 |
| `screens/DashReviews.dc.html` | My reviews | 390×844 |
| `screens/DashChangePassword.dc.html` | Change password | 390×844 |
| `screens/DashDeskHome.dc.html` | Desktop · Home | 1440×900 |
| `screens/DashDeskOrders.dc.html` | Desktop · Orders + detail panel | 1440×900 |
| `screens/DashDeskOffers.dc.html` | Desktop · My offers | 1440×900 |
| `screens/DashNotices.dc.html` | Notices from Wafferli | 390×1240 |
| `screens/DashNoticesEmpty.dc.html` | Notices · Empty | 390×844 |
| `screens/DashNotifSetup.dc.html` | Notifications & sound · Problem | 390×1000 |
| `screens/DashNotifSetupGuide.dc.html` | Notifications & sound · OK + guide | 390×1180 |
| `screens/DashHomeNotifOff.dc.html` | Home · Notifications off banner | 390×1300 |
| `screens/DashNotifBanner.dc.html` | Notifications-off banner | 358×72 |

### مكونات مشتركة لتطبيق الزبون (Components)

| الملف | الشاشة | المقاس |
| --- | --- | --- |
| `screens/Main.dc.html` | Building blocks | 1400×3700 |
| `screens/BottomNav.dc.html` | BottomNav | 390×72 |
| `screens/TopBar.dc.html` | TopBar | 390×64 |
| `screens/OfferCardWide.dc.html` | OfferCardWide | 272×320 |
| `screens/OfferCardCompact.dc.html` | OfferCardCompact | 173×284 |
| `screens/ShopAvatar.dc.html` | ShopAvatar | 72×72 |
| `screens/EmptyState.dc.html` | EmptyState | 390×420 |
| `screens/Skeleton.dc.html` | Skeleton | 390×660 |
| `screens/CartBar.dc.html` | CartBar | 390×68 |

### تطبيق الزبون (Expo) (Customer app)

| الملف | الشاشة | المقاس |
| --- | --- | --- |
| `screens/SignUp.dc.html` | Sign up | 390×844 |
| `screens/Login.dc.html` | Login | 390×844 |
| `screens/Home.dc.html` | Home | 390×2180 |
| `screens/Search.dc.html` | Search | 390×1150 |
| `screens/SearchEmpty.dc.html` | Search · No results | 390×844 |
| `screens/Shops.dc.html` | Shops tab | 390×1400 |
| `screens/ShopsEmpty.dc.html` | Shops · Empty category | 390×844 |
| `screens/OfferDetails.dc.html` | Offer details | 390×1290 |
| `screens/OfferDetailsClosed.dc.html` | Offer details · Shop closed | 390×1370 |
| `screens/Shop.dc.html` | Shop | 390×1760 |
| `screens/ShopAllDamascus.dc.html` | Shop · Delivers to all Damascus | 390×1690 |
| `screens/ShopClosed.dc.html` | Shop · Closed, few ratings | 390×1760 |
| `screens/CartConflict.dc.html` | Cart · Different shop popup | 390×844 |
| `screens/Cart.dc.html` | Cart | 390×844 |
| `screens/CartBelowMin.dc.html` | Cart · Below minimum | 390×844 |
| `screens/CartEmpty.dc.html` | Cart · Empty | 390×844 |
| `screens/Checkout.dc.html` | Checkout | 390×1390 |
| `screens/OrderSent.dc.html` | Order sent | 390×844 |
| `screens/Account.dc.html` | Account | 390×1000 |
| `screens/NotificationSettings.dc.html` | Notification settings | 390×844 |
| `screens/Addresses.dc.html` | My addresses | 390×844 |
| `screens/ChangePassword.dc.html` | Change password | 390×844 |
| `screens/LogoutConfirm.dc.html` | Logout confirmation | 390×844 |
| `screens/Orders.dc.html` | My orders · Current | 390×1240 |
| `screens/OrdersPast.dc.html` | My orders · Past | 390×1360 |
| `screens/OrdersEmpty.dc.html` | My orders · Empty | 390×844 |
| `screens/OrdersLoading.dc.html` | My orders · Loading | 390×844 |
| `screens/OrderTrack.dc.html` | Tracking · Waiting for shop | 390×1270 |
| `screens/OrderTrackCancel.dc.html` | Tracking · Cancel confirm | 390×844 |
| `screens/OrderTrackPreparing.dc.html` | Tracking · Preparing | 390×1230 |
| `screens/OrderTrackOnway.dc.html` | Tracking · Out for delivery | 390×1250 |
| `screens/OrderTrackPickup.dc.html` | Tracking · Pickup ready | 390×1130 |
| `screens/OrderTrackRejected.dc.html` | Tracking · Rejected | 390×1000 |
| `screens/OrderTrackTimeout.dc.html` | Tracking · Auto-cancelled | 390×1000 |
| `screens/OrderConfirm.dc.html` | Did it arrive? | 390×844 |
| `screens/OrderRating.dc.html` | Rating · 4 stars | 390×844 |
| `screens/OrderThanks.dc.html` | Thank you | 390×844 |
| `screens/Complaint.dc.html` | Complaint form | 390×1200 |
| `screens/ComplaintFilled.dc.html` | Complaint form · Filled | 390×1220 |
| `screens/ComplaintStatus.dc.html` | Complaint · In review | 390×900 |
| `screens/ComplaintResolved.dc.html` | Complaint · Resolved | 390×1060 |
| `screens/Splash.dc.html` | Splash | 390×844 |
| `screens/ForceUpdate.dc.html` | Force update | 390×844 |
| `screens/NoInternet.dc.html` | No internet | 390×844 |
| `screens/HomeOffline.dc.html` | Home · Offline banner | 390×844 |
| `screens/GenericError.dc.html` | Generic error | 390×844 |
| `screens/NotifPermission.dc.html` | Notification permission | 390×844 |

### صفحة الهبوط (Landing page)

| الملف | الشاشة | المقاس |
| --- | --- | --- |
| `screens/LandingDesktop.dc.html` | Landing page · 1440 | 1440×5443 |
| `screens/LandingMobile.dc.html` | Landing page · Mobile 390 | 390×6220 |
| `screens/PhoneHome.dc.html` | Phone · Home | 300×640 |
| `screens/PhoneOffer.dc.html` | Phone · Offer details | 300×640 |
| `screens/PhoneTracking.dc.html` | Phone · Order tracking | 300×640 |
