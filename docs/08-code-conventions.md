# 08. 휴대폰 코드·파일 컨벤션

이 기준은 Expo Router와 React Native로 구성한 휴대폰 앱의 `app/`과 `src/`에 적용한다. 경로의 실제 소유자와 실행 명령은 [코드 가이드](07-codebase-guide.md)를 따른다. 기존 코드에는 해당 기능을 고칠 때 점진 적용한다.

## 필수

- `app/`은 Expo Router 라우트와 레이아웃을 소유한다. 기존 URL, 파라미터, 루트 Stack 옵션을 보존하고 새 기능 화면의 기본 위치는 `src/features/<feature>/screens/<Name>Screen.tsx`다. 라우트는 Expo Router의 default export를 유지한다.
- 도메인 규칙·DTO·쿼리 키·기능 상태는 소유 feature에 둔다. 순수 공통 UI·토큰·유틸은 `src/shared/`에 두고 새 코드는 feature에 의존하지 않는다. 인증된 API, 공통 캐시, 앱 수명주기 등 기능을 조합하는 코드는 `src/services/`, provider 또는 기존 실행 진입점에서 연결한다. 인증·세션처럼 기존 의존 관계가 있는 코드는 동작을 확인하며 별도 단계에서 정리한다.
- 다른 기능이 쓰는 값은 해당 기능의 공개 진입점에서 명시적으로 내보낸다. 공개 진입점은 명시적으로 소유한 파일 하나여도 된다. 여러 모듈을 묶는 barrel은 실제 소비가 있을 때 사용한다. 같은 기능의 내부 구현은 소유 파일에서 직접 가져온다. 경로를 옮길 때 Metro·Jest·Expo Router와 네이티브 진입점의 호출 및 초기화 순서를 확인한다.
- 원격 데이터는 기존 TanStack Query와 쿼리 키를 사용한다. 화면의 일시 상태는 화면 또는 인접 컴포넌트에 둔다. 여러 화면에서 공유해야 하는 상태는 해당 도메인의 기존 store를 사용하고 서버 응답을 중복 저장할 때는 동기화 책임을 명시한다. 일부 페이지만 로드한 목록에서 항목 전체를 고르거나 부재를 판정해야 하면 해당 선택 경계에서 전체 범위를 조회한다. 최초 조회 중·실패·오프라인 대기와 확인된 빈 목록을 구분한다.
- 화면 포커스·언마운트·AppState·세션 교체를 구분한다. 타이머, 구독, 리스너는 연결 지점에서 정리한다. 지연 응답이 다른 기록이나 세션에 반영될 수 있는 작업은 기존 세션·화면 수명 가드를 재사용한다. 백그라운드 및 네이티브 동작은 기존 진입점과 수명을 보존한다. 네이티브 상태 게시와 영속화는 실제 전환이 수락된 뒤에 실행한다. 서버 ACK와 로컬 정리처럼 한 트랜잭션으로 묶을 수 없는 경계는 실패 시 보존되는 항목과 재시도 범위를 기록한다.
- API 필드·영속 저장 키·네이티브 payload를 유지한다. 혼동하기 쉬운 내부 수치에는 `distanceMeters`, `durationSec`, `timestampMs`처럼 단위를 드러내고 변환은 경계에서 한다. 기존 DTO와 로컬 값의 단위가 다르면 매핑에서 명시한다. 저장 여부는 원본 수치의 규칙으로 계산하고 다른 화면은 그 결과를 재사용한다. 표시를 위해 반올림한 수치로 저장 규칙을 다시 판정하지 않는다.
- 화면은 기존 디자인 토큰과 공통 컴포넌트를 사용한다. 화면을 추출할 때 접근성 이름·역할·상태, 다국어, 글자 확대, safe area와 플랫폼별 동작을 확인한다. 아이콘 전용 버튼에는 번역된 이름을 주고, 선택과 비활성 상태는 색이나 모양과 함께 접근성 상태로 제공한다. 테스트는 역할·이름·상태를 조회하고 실제 스크린리더 발화와 포커스 순서는 기기에서 확인한다.
- 테스트는 사용자가 관찰하는 결과와 공개 계약을 확인한다. 라우트, 캐시 갱신, 지연 작업, 실패 후 복구처럼 변경으로 깨질 수 있는 경로를 우선한다. Jest 대역으로 확인한 구간과 실제 기기 검증을 구분한다.

## 권장

- 새 화면은 `Screen`, 재사용 UI는 역할을 드러내는 PascalCase 이름, 훅 파일은 `use…`, 순수 함수와 서비스 파일은 camelCase를 사용한다. 새 모듈의 공개 컴포넌트·훅·일반 함수는 named 함수 선언을 기본으로 삼고, 기존 파일에서는 가까운 코드의 관례를 고려한다.
- 화면에서만 쓰는 컴포넌트·스타일·훅은 화면 폴더에 둔다. 여러 화면이 쓰는 것은 feature의 `components/` 또는 `hooks/`로 올린다. 화면 하나에도 여러 파일이 실제로 필요할 때 폴더를 만든다.
- 새 코드에서 HTTP 호출과 DTO 매핑은 `api/`, 쿼리·mutation과 캐시 처리는 `queries/`, UI 상태·부수효과 결합은 `hooks/`, 도메인 규칙·타입은 `models/`, 비 React 작업 조정은 `services/`를 사용한다. 기존 `viewmodels/`·`services/`는 수정 대상의 책임을 확인하면서 옮긴다.
- 렌더링으로 계산할 수 있는 값은 렌더링에서 계산하고 사용자 행동은 이벤트 핸들러에서 다룬다. React Compiler가 활성화돼 있다. 수동 memo는 외부 소비자가 참조 안정성에 의존하거나 성능 근거가 있을 때 유지한다. 제거할 때 effect 의존성, 네이티브 props, 언어 전환을 확인한다.
- props와 반환값은 컴파일러가 추론하기 어려운 공개 경계에 우선 타입을 둔다. 외부 입력과 route 파라미터는 사용 전에 검증한다. 구체적인 스타일은 컴포넌트 가까이 두고 여러 화면의 의미 있는 스타일만 기존 토큰에 올린다.
- ESLint는 기존 Expo 설정과 `npm run lint`를 사용한다. 포맷과 기능 변경은 검토할 때 구분하고 [변경 파일 스타일 검사](#변경-파일-스타일-검사)로 변경 파일과 전체 구현의 적용 범위를 확인한다.

## 검토 신호

함수 30줄, 컴포넌트·훅 150줄, 파일 300줄 전후에서 책임과 호출 경로를 검토한다. 응집된 JSX·스타일이나 분리하면 흐름을 추적하기 어려운 코드는 함께 둘 수 있다. 분리 기준은 이름 붙일 수 있는 독립 책임, 재사용 수요, 뚜렷한 수명주기 또는 검증 경계다.

## 파일과 이름 빠른 참조

| 대상 | 예 | 적용 |
| --- | --- | --- |
| Expo Router | `app/running-record-detail.tsx`, `app/user/_layout.tsx` | 기존 공개 URL과 Expo 규칙을 따르고 파일은 화면 연결 중심으로 둔다. |
| 화면·화면 폴더 | `screens/runningRecordDetail/RunningRecordDetailScreen.tsx` | 화면은 PascalCase에 `Screen`, 인접 폴더는 camelCase를 사용한다. |
| 컴포넌트·훅 | `ConnectedShoeCard.tsx`, `useShoeList.ts` | 컴포넌트는 PascalCase, 훅은 `use`로 시작한다. 자체 스타일이 길어지면 `ConnectedShoeCard.styles.ts`처럼 인접 배치한다. |
| 플랫폼 구현 | `RouteMap.ios.tsx`, `RouteMap.android.tsx` | 구현 차이가 클 때 확장자를 나누고 호출자는 suffix 없이 가져온다. 작은 분기는 기존 `Platform` 확인을 사용한다. |
| 테스트 | `RunningRecordDetailScreen.test.tsx`, `kilometerSplits.test.ts` | 소유 기능의 `__tests__/` 또는 이미 쓰는 인접 테스트 경로를 따른다. |
| import | `~/shared/components/typography`, `./ConnectedShoeCard` | 기능 간·공통 경계는 `~/*`(`src/*`), 인접 파일은 상대 경로를 사용한다. `@/*`는 기존 `app/*` 별칭이다. 타입만 쓰면 `import type`을 사용한다. |
| 이벤트·Boolean | `onSave`, `handleSave`, `isSaving`, `hasSaveError`, `canSave` | 소비자가 제공하는 콜백과 해당 화면의 이벤트 핸들러를 구분하고 상태명은 조건절에서 읽히게 쓴다. |
| 코드 포맷 | 2칸 들여쓰기, 작은따옴표, 세미콜론, 여러 줄의 trailing comma | 신규 코드는 100열 전후를 권장하고 기존 파일에서는 인접 코드 스타일을 따른다. |
| API·쿼리·스토어·모델 | `runningApi.ts`, `runningQueries.ts`, `authStore.ts`, `RunningRecord.ts` | 전송과 캐시의 이름을 구분한다. 자체 상태는 도메인 이름과 `Store`를, 대표 타입은 타입 이름을 쓴다. |
| 표시 포맷·기본값 | `RunningStatusFormat.distance(distanceMeters, { includeUnit: false })` | 단위가 분리된 UI에서만 옵션을 넘긴다. 기본 단위와 결측 표시 `--`를 유지한다. |

[TypeScript 설정](../tsconfig.json)의 `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `useUnknownInCatchVariables`를 따른다. 배열 조회와 경계 값은 좁혀서 사용하고, optional 필드를 생략하는 동작과 명시적으로 `undefined`를 넣는 동작을 구분한다. 비동기 오류는 실제 타입을 확인한 뒤 표시하거나 상위 소유자에 위임한다.

렌더링하는 화면 문구는 `useAppTranslation()`으로 구독한다. 지연 오류처럼 응답 시점에만 표시하는 문구는 현재 포커스와 세션을 확인한 뒤 그 시점의 언어로 번역한다. 화면·패널 교체가 정상 흐름인 작업은 요청을 시작한 UI가 사라져도 결과를 처리할 공통 소유자를 둔다. 예를 들어 상세 화면의 헤더는 `const t = useAppTranslation()`으로 구독한 뒤 `t("러닝 기록")`을 렌더한다. GPS 좌표 변환은 기존 running 경로 유틸을 직접 호출하고 화면에서는 지도와 경로 없는 상세 중 어떤 상태를 표시할지 결정한다.

## 변경 파일 스타일 검사

명령은 휴대폰 앱 폴더에서 실행한다. 모든 모드에서 `.generated.ts`와 `.generated.tsx`를 제외한다. 디렉터리명이 `generated`여도 그 안에 있는 수기 파일은 검사 대상이다. 기본 검사는 Git 변경의 기존 Expo ESLint와 내부 직접 import를 확인한다. [Prettier 설정](../.prettierrc.json)은 새 파일과 비교 기준에서 이미 해당 형식이던 파일에 적용한다. Git에서 확인한 이동과 내용 그대로의 미스테이징 이동은 이전 파일 형식으로 판정한다. 검사가 기존 형식 경로를 출력하면 명시 경로로 포맷을 확인하거나 적용할 수 있다.

| 명령 | 대상과 동작 |
| --- | --- |
| `npm run check:code` | `app/`과 `src/`의 수기 TypeScript 라우트와 구현을 Prettier·Expo ESLint·같은 기능 내부 직접 import 기준으로 검사한다. Git 메타데이터 없이 실행할 수 있다. |
| `npm run format:code` | 전체 검사와 같은 범위에 Prettier를 적용한다. |
| `npm run check:changed` | HEAD 기준으로 stage된 파일, 작업 트리 변경 및 추적되지 않은 `app/`·`src/`의 TS·TSX를 검사한다. |
| `npm run check:changed -- --base <기준 브랜치>` | HEAD와 기준 브랜치의 공통 조상 이후 변경 및 현재 작업 트리를 검사한다. |
| `npm run check:changed -- 'app/(tabs)/running.tsx'` | 지정한 파일의 포맷과 린트를 검사한다. 명시 파일 모드는 Git 메타데이터 없이 사용할 수 있다. |
| `npm run format:changed -- <파일 경로…>` | 지정 범위에 Prettier를 적용한다. 검사와 같은 기본 범위 및 `--base` 선택도 지원한다. |

전체 모드에서는 `__tests__/`·`__mocks__/`, `.test.ts(x)`·`.spec.ts(x)`와 `src/test-utils/`를 제외한다. 변경 또는 명시 파일 모드에서는 해당 테스트 파일을 선택할 수 있다.
