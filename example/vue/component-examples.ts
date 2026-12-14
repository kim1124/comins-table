// The Vue page mirrors the React card inventory; support is declared separately.
export const componentExamples = [
  {
    "id": "button",
    "ko": {
      "title": "Button 예제",
      "description": "header.components와 cell.components로 Button callback을 연결하고 공유 이벤트 로그를 갱신합니다."
    },
    "en": {
      "title": "Button example",
      "description": "Connect Button callbacks through header.components and cell.components and update the shared event log."
    }
  },
  {
    "id": "input",
    "ko": {
      "title": "Input Field 예제",
      "description": "Cell 입력값을 내부 draft로 유지하고 Enter 또는 Blur에서 외부 data 변경을 commit하는 Input 예제입니다."
    },
    "en": {
      "title": "Input Field example",
      "description": "Keep Cell input in an internal draft and commit external data changes on Enter or Blur."
    }
  },
  {
    "id": "checkbox",
    "ko": {
      "title": "Checkbox 예제",
      "description": "Boolean 값을 checked 상태로 렌더링하고 immutable update로 갱신하는 Checkbox 예제입니다."
    },
    "en": {
      "title": "Checkbox example",
      "description": "Render Boolean values as checked state and update them immutably."
    }
  },
  {
    "id": "radio",
    "ko": {
      "title": "Radio Button 예제",
      "description": "역할 값을 선택하는 Radio Button 예제입니다."
    },
    "en": {
      "title": "Radio Button example",
      "description": "Select a role with Radio Buttons."
    }
  },
  {
    "id": "select",
    "ko": {
      "title": "Select Option Box 예제",
      "description": "옵션 목록에서 값을 선택하고 Row data를 갱신하는 Select Option Box 예제입니다."
    },
    "en": {
      "title": "Select Option Box example",
      "description": "Select an option and update Row data."
    }
  },
  {
    "id": "toggle",
    "ko": {
      "title": "Toggle Button 예제",
      "description": "Boolean 값을 토글 버튼으로 표현하는 Toggle Button 예제입니다."
    },
    "en": {
      "title": "Toggle Button example",
      "description": "Represent Boolean values with Toggle Buttons."
    }
  },
  {
    "id": "progress",
    "ko": {
      "title": "Progress Component 예제",
      "description": "숫자 값을 진행률로 표현하는 Progress Component 예제입니다."
    },
    "en": {
      "title": "Progress Component example",
      "description": "Represent numeric values as progress."
    }
  },
  {
    "id": "menu",
    "ko": {
      "title": "Header Menu 예제",
      "description": "Header 버튼 바로 아래에 popover 메뉴를 표시하고 item 선택 이벤트를 확인하는 Header Menu 예제입니다."
    },
    "en": {
      "title": "Header Menu example",
      "description": "Open a popover menu below the Header button and inspect item selection events."
    }
  },
  {
    "id": "virtual-list",
    "ko": {
      "title": "Virtual Scroll Item List 기본 예제",
      "description": "미선택 상태에서는 5개 preview를 표시하고, 단일 Row 선택 시 전체 목록 virtual scroll을 활성화하는 기본 예제입니다."
    },
    "en": {
      "title": "Virtual Scroll Item List basics",
      "description": "Show a five-item preview with no selection and enable full virtual scrolling when one Row is selected."
    }
  },
  {
    "id": "virtual-list-more",
    "ko": {
      "title": "Virtual Scroll Item List More 예제",
      "description": "Item 클릭으로 일반 Row 선택 규칙을 적용하고, More 클릭으로 해당 Row를 단독 선택한 뒤 전체 목록을 확장하는 예제입니다."
    },
    "en": {
      "title": "Virtual Scroll Item List More example",
      "description": "Apply standard Row selection on item click, then select only that Row and expand the full list on More."
    }
  },
  {
    "id": "virtual-list-search",
    "ko": {
      "title": "Virtual Scroll Item List Search 예제",
      "description": "단일 Row 선택 시 검색 input을 표시하고 필터링된 virtual range를 확인하는 검색 예제입니다."
    },
    "en": {
      "title": "Virtual Scroll Item List Search example",
      "description": "Show a search input for a single selected Row and inspect the filtered virtual range."
    }
  },
  {
    "id": "renderer",
    "ko": {
      "title": "Custom Renderer 예제",
      "description": "사용자가 직접 만든 Vue renderer를 Header와 Cell에 연결하는 커스텀 컴포넌트 예제입니다."
    },
    "en": {
      "title": "Custom Renderer example",
      "description": "Connect a custom Vue renderer to the Header and Cell."
    }
  }
] as const;
