# 08. 휴대폰 코드·파일 컨벤션

이 기준은 Expo Router와 React Native로 구성한 휴대폰 앱의 `app/`과 `src/`에 적용한다. 경로의 실제 소유자와 실행 명령은 [코드 가이드](07-codebase-guide.md)를 따른다. 기존 코드에는 해당 기능을 고칠 때 점진 적용한다.

## 필수

- `app/`은 Expo Router 라우트와 레이아웃을 소유한다. 기존 URL, 파라미터, 루트 Stack 옵션을 보존하고 새 기능 화면의 기본 위치는 `src/features/<feature>/screens/<Name>Screen.tsx`다. 라우트는 Expo Router의 default export를 유지한다.
- 도메인 규칙·DTO·쿼리 키·기능 상태는 소유 feature에 둔다. 순수 공통 UI·토큰·유틸은 `src/shared/`에 두고 새 코드는 feature에 의존하지 않는다. 인증된 API, 공통 캐시, 앱 수명주기 등 기능을 조합하는 코드는 `src/services/`, provider 또는 기존 실행 진입점에서 연결한다. 인증·세션처럼 기존 의존 관계가 있는 코드는 동작을 확인하며 별도 단계에서 정리한다.
- 다른 기능이 쓰는 값은 해당 기능의 공개 진입점에서 명시적으로 내보낸다. 공개 진입점은 명시적으로 소유한 파일 하나여도 된다. 여러 모듈을 묶는 barrel은 실제 소비가 있을 때 사용한다. 같은 기능의 내부 구현은 소유 파일에서 직접 가져온다. 경로를 옮길 때 Metro·Jest·Expo Router와 네이티브 진입점의 호출 및 초기화 순서를 확인한다.
- 원격 데이터는 기존 TanStack Query와 쿼리 키를 사용한다. 화면의 일시 상태는 화면 또는 인접 컴포넌트에 둔다. 여러 화면에서 공유해야 하는 상태는 해당 도메인의 기존 store를 사용하고 서버 응답을 중복 저장할 때는 동기화 책임을 명시한다.
- 화면 포커스·언마운트·AppState·세션 교체를 구분한다. 타이머, 구독, 리스너는 연결 지점에서 정리한다. 지연 응답이 다른 기록이나 세션에 반영될 수 있는 작업은 기존 세션·화면 수명 가드를 재사용한다. 백그라운드 및 네이티브 동작은 기존 진입점과 수명을 보존한다.
- API 필드·영속 저장 키·네이티브 payload를 유지한다. 혼동하기 쉬운 내부 수치에는 `distanceMeters`, `durationSec`, `timestampMs`처럼 단위를 드러내고 변환은 경계에서 한다. 기존 DTO와 로컬 값의 단위가 다르면 매핑에서 명시한다.
- 화면은 기존 디자인 토큰과 공통 컴포넌트를 사용한다. 추출할 때 접근성 이름·역할·상태, 다국어, 글자 확대, safe area와 플랫폼별 동작을 확인한다.
- 테스트는 사용자가 관찰하는 결과와 공개 계약을 확인한다. 라우트, 캐시 갱신, 지연 작업, 실패 후 복구처럼 변경으로 깨질 수 있는 경로를 우선한다. Jest 대역으로 확인한 구간과 실제 기기 검증을 구분한다.

## 권장

- 새 화면은 `Screen`, 재사용 UI는 역할을 드러내는 PascalCase 이름, 훅 파일은 `use…`, 순수 함수와 서비스 파일은 camelCase를 사용한다. 새 모듈의 공개 컴포넌트·훅·일반 함수는 named 함수 선언을 기본으로 삼고, 기존 파일에서는 가까운 코드의 관례를 고려한다.
- 화면에서만 쓰는 컴포넌트·스타일·훅은 화면 폴더에 둔다. 여러 화면이 쓰는 것은 feature의 `components/` 또는 `hooks/`로 올린다. 화면 하나에도 여러 파일이 실제로 필요할 때 폴더를 만든다.
- 새 코드에서 HTTP 호출과 DTO 매핑은 `api/`, 쿼리·mutation과 캐시 처리는 `queries/`, UI 상태·부수효과 결합은 `hooks/`, 도메인 규칙·타입은 `models/`, 비 React 작업 조정은 `services/`를 사용한다. 기존 `viewmodels/`·`services/`는 수정 대상의 책임을 확인하면서 옮긴다.
- 렌더링으로 계산할 수 있는 값은 렌더링에서 계산하고 사용자 행동은 이벤트 핸들러에서 다룬다. React Compiler가 활성화돼 있다. 수동 memo는 외부 소비자가 참조 안정성에 의존하거나 성능 근거가 있을 때 유지한다. 제거할 때 effect 의존성, 네이티브 props, 언어 전환을 확인한다.
- props와 반환값은 컴파일러가 추론하기 어려운 공개 경계에 우선 타입을 둔다. 외부 입력과 route 파라미터는 사용 전에 검증한다. 구체적인 스타일은 컴포넌트 가까이 두고 여러 화면의 의미 있는 스타일만 기존 토큰에 올린다.
- ESLint는 기존 Expo 설정과 `npm run lint`를 사용한다. 포매터를 도입할 경우 동작 변경과 별도로 검토하고, 점진 적용 범위를 먼저 정한다.

## 검토 신호

함수 30줄, 컴포넌트·훅 150줄, 파일 300줄 전후에서 책임과 호출 경로를 검토한다. 응집된 JSX·스타일이나 분리하면 흐름을 추적하기 어려운 코드는 함께 둘 수 있다. 분리 기준은 이름 붙일 수 있는 독립 책임, 재사용 수요, 뚜렷한 수명주기 또는 검증 경계다.

## 파일과 이름 빠른 참조

| 대상 | 예 | 적용 |
| --- | --- | --- |
| Expo Router | `app/running-record-detail.tsx`, `app/user/_layout.tsx` | 기존 공개 URL과 Expo 규칙을 따르고 파일은 화면 연결 중심으로 둔다. |
| 화면·화면 폴더 | `screens/running-record-detail/RunningRecordDetailScreen.tsx` | 화면은 PascalCase에 `Screen`, 인접 폴더는 kebab-case를 사용한다. |
| 컴포넌트·훅 | `ConnectedShoeCard.tsx`, `useShoeList.ts` | 컴포넌트는 PascalCase, 훅은 `use`로 시작한다. 자체 스타일이 길어지면 `ConnectedShoeCard.styles.ts`처럼 인접 배치한다. |
| 플랫폼 구현 | `RouteMap.ios.tsx`, `RouteMap.android.tsx` | 구현 차이가 클 때 확장자를 나누고 호출자는 suffix 없이 가져온다. 작은 분기는 기존 `Platform` 확인을 사용한다. |
| 테스트 | `RunningRecordDetailScreen.test.tsx`, `kilometerSplits.test.ts` | 소유 기능의 `__tests__/` 또는 이미 쓰는 인접 테스트 경로를 따른다. |
| import | `~/shared/components/typography`, `./ConnectedShoeCard` | 기능 간·공통 경계는 `~/*`(`src/*`), 인접 파일은 상대 경로를 사용한다. `@/*`는 기존 `app/*` 별칭이다. 타입만 쓰면 `import type`을 사용한다. |
| 이벤트·Boolean | `onSave`, `handleSave`, `isSaving`, `hasSaveError`, `canSave` | 소비자가 제공하는 콜백과 해당 화면의 이벤트 핸들러를 구분하고 상태명은 조건절에서 읽히게 쓴다. |
| 포맷·기본값 | `RunningStatusFormat.distance(distanceMeters, { includeUnit: false })` | 단위가 분리된 UI에서만 옵션을 넘긴다. 기본 단위와 결측 표시 `--`를 유지한다. |

[TypeScript 설정](../tsconfig.json)의 `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `useUnknownInCatchVariables`를 따른다. 배열 조회와 경계 값은 좁혀서 사용하고, optional 필드를 생략하는 동작과 명시적으로 `undefined`를 넣는 동작을 구분한다. 비동기 오류는 실제 타입을 확인한 뒤 표시하거나 상위 소유자에 위임한다.

화면 카피는 `useAppTranslation()`을 사용하며 앱 실행 중 언어 변경이 반영되어야 한다. 예를 들어 상세 화면의 헤더는 `const t = useAppTranslation()`으로 구독한 뒤 `t("러닝 기록")`을 렌더한다. GPS 좌표 변환은 기존 running 경로 유틸을 직접 호출하고 화면에서는 지도와 경로 없는 상세 중 어떤 상태를 표시할지 결정한다.
