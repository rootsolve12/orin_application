package com.orin.mobile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

data class WorkspaceState(
    val loading: Boolean = true,
    val events: List<Event> = emptyList(),
    val error: String? = null,
)

class WorkspaceViewModel(repository: EventsRepository, uid: String, isOrganizer: Boolean) : ViewModel() {
    val state = repository.observeEvents(uid, isOrganizer)
        .map { WorkspaceState(loading = false, events = it) }
        .catch { failure ->
            emit(WorkspaceState(loading = false, error = failure.localizedMessage ?: "Connection unavailable"))
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), WorkspaceState())

    companion object {
        fun factory(repository: EventsRepository, uid: String, isOrganizer: Boolean): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    WorkspaceViewModel(repository, uid, isOrganizer) as T
            }
    }
}
