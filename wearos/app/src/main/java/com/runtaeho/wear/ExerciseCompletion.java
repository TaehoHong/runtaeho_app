package com.runtaeho.wear;

import androidx.health.services.client.data.ExerciseEndReason;
import androidx.health.services.client.data.ExerciseStateInfo;

/** Use public Java IntDef constants as in ExerciseOwnership. Recovery may lack an end reason. */
final class ExerciseCompletion {
    static String title(ExerciseStateInfo state) {
        if (state != null) {
            if (state.getEndReason() == ExerciseEndReason.USER_END) return "러닝 완료";
            if (state.getEndReason() == ExerciseEndReason.AUTO_END_PERMISSION_LOST) return "권한 문제로 운동 종료";
        }
        return "운동 종료";
    }
}
