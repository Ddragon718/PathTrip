import XCTest

// Run in an iOS UI testing target against a clean simulator with PathTrip installed.
final class ItineraryFlowTests: XCTestCase {
    @MainActor
    func testPlanSampleDay() throws {
        continueAfterFailure = false
        let app = XCUIApplication(bundleIdentifier: "com.pathtrip.app")
        // expo-blur uses these test arguments to avoid a paused animator
        // that otherwise keeps XCTest waiting for 60 seconds on every tap.
        app.launchArguments += ["-detoxServer", "local", "-detoxSessionId", "itinerary"]
        app.launch()
        func control(_ label: String) -> XCUIElement {
            app.descendants(matching: .any)
                .matching(NSPredicate(format: "label == %@", label)).firstMatch
        }
        @discardableResult
        func check(_ label: String) -> XCUIElement {
            let element = control(label)
            XCTAssertTrue(element.waitForExistence(timeout: 8), "Missing \(label)")
            return element
        }
        func tap(_ label: String) {
            let element = check(label)
            let hittable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hittable == true"), object: element)
            wait(for: [hittable], timeout: 5)
            element.tap()
        }
        func capture(_ name: String) {
            let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            image.name = name
            image.lifetime = .keepAlways
            add(image)
        }
        if !check("미리 둘러보기").isHittable { app.swipeUp() }
        tap("미리 둘러보기")
        check("동네에 물어보기")
        tap("내 여행")
        if control("내 여행 목록 펼치기").waitForExistence(timeout: 3) {
            tap("내 여행 목록 펼치기")
        }
        tap("느리게 걷는 제주 여행 계획 열기")
        check("미정 4곳 날짜 함께 정하기")
        let first = check("전체 4")
        XCTAssertGreaterThanOrEqual(first.frame.minX, app.frame.minX)
        tap("느리게 걷는 제주 여행 이름과 날짜 수정")
        check("여행 수정")
        tap("저장")
        capture("dates")
        tap("미정 4곳 날짜 함께 정하기")
        check("날짜에 배정")
        tap("저장")
        tap("출발 시각과 출발지 수정")
        check("출발 설정")
        tap("저장")
        check("출발 시각과 출발지 수정")
        capture("scheduled")
        tap("추천 동선")
        tap("동선 추천받기")
        check("1일차 동선")
        capture("timeline")
        tap("저장 동선")
        check("저장한 동선 0")
        capture("saved")
    }
}
